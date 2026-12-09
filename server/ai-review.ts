import { reserveAiBudget } from "./ai-budget";
import { getReviewCriteria, writeReviewPurpose } from "./review-criteria";
import { randomUUID } from "node:crypto";
import type {
  Assessment,
  AiReviewState,
  AiRun,
  ReviewReference,
} from "../lib/ai-review";
import type { Database } from "./db";
import { AppError } from "./errors";
import {
  REVIEW_BATCH_SIZE,
  REVIEW_RUBRIC,
  openaiReview,
  reviewConfigured,
  reviewModel,
  referencesForPurpose,
  validateAssessments,
  type ReviewEvidence,
  type ReviewProvider,
  type ReviewProviderInput,
} from "./ai-review-provider";
function legacyScope(run: Run, title: string) {
  return (
    run.rubric_version !== REVIEW_RUBRIC &&
    !(/\bframer\b/i.test(title) && /\bframer\b/i.test(run.purpose))
  );
}

type Run = AiRun & {
  user_id: string;
  playlist_id: string;
  lease_token: string | null;
  lease_until: Date | null;
  rubric_version: string;
};
const uuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export function validatePlaylist(value: unknown): asserts value is string {
  if (typeof value !== "string" || !/^[\w-]{10,150}$/.test(value))
    throw new AppError("invalid", "Choose a valid playlist.");
}
function selection(value: unknown): string[] {
  if (
    !Array.isArray(value) ||
    !value.length ||
    value.length > 5000 ||
    value.some((id) => typeof id !== "string" || !id.length || id.length > 512)
  )
    throw new AppError("invalid", "Select between 1 and 5,000 entries.");
  return [...new Set(value as string[])];
}
async function ownedPlaylist(
  db: Database,
  userId: string,
  playlist: string,
  lock = false,
) {
  const row = (
    await db.query<{
      active_import_id: string | null;
      review_revision: number;
    }>(
      `SELECT active_import_id,review_revision FROM library_playlist WHERE user_id=$1 AND youtube_id=$2${lock ? " FOR UPDATE" : ""}`,
      [userId, playlist],
    )
  ).rows[0];
  if (!row) throw new AppError("not_found", "Playlist not found.", 404);
  return row;
}
async function ownedRun(db: Database, userId: string, id: string) {
  if (!uuid(id)) throw new AppError("invalid", "Choose a valid AI review.");
  const run = (
    await db.query<Run>(
      "SELECT * FROM ai_review_run WHERE id=$1 AND user_id=$2 AND created_at>now()-interval '30 days'",
      [id, userId],
    )
  ).rows[0];
  if (!run)
    throw new AppError("not_found", "AI review not found or expired.", 404);
  return run;
}

export async function startAiReview(
  db: Database,
  userId: string,
  body: Record<string, unknown>,
  model = reviewModel(),
) {
  validatePlaylist(body.playlist);
  if (
    !uuid(body.snapshot) ||
    typeof body.purpose !== "string" ||
    body.purpose.trim().length < 20 ||
    body.purpose.length > 1500
  )
    throw new AppError(
      "invalid",
      "Describe your playlist's purpose in 20–1,500 characters.",
    );
  const playlist = body.playlist,
    snapshot = body.snapshot,
    purpose = body.purpose.trim();
  const ids = body.ids === undefined ? null : selection(body.ids);
  return db.transaction(async (tx) => {
    const current = await ownedPlaylist(tx, userId, playlist, true);
    if (current.active_import_id !== snapshot)
      throw new AppError(
        "snapshot_changed",
        "Reload the playlist before starting an AI review.",
        409,
      );
    await tx.query(
      "UPDATE ai_review_run SET state='cancelled',lease_token=NULL,lease_until=NULL,error_message='The imported snapshot changed. Start a new review.',updated_at=now() WHERE user_id=$1 AND playlist_id=$2 AND snapshot_id<>$3 AND state IN ('queued','running','paused')",
      [userId, playlist, snapshot],
    );
    const active = (
      await tx.query<Run>(
        "SELECT * FROM ai_review_run WHERE user_id=$1 AND playlist_id=$2 AND state IN ('queued','running','paused')",
        [userId, playlist],
      )
    ).rows[0];
    if (active)
      throw new AppError(
        "ai_active",
        "An AI review already exists. Resume or cancel it before starting another.",
        409,
      );
    await writeReviewPurpose(
      tx,
      userId,
      playlist,
      purpose,
      body.purposeRevision,
    );
    const entries = (
      await tx.query<{
        playlist_item_id: string;
        decision: string;
        updated_at: string | null;
        prior_reviewed: boolean;
      }>(
        `
      SELECT i.playlist_item_id,coalesce(d.decision,'unreviewed') AS decision,d.updated_at::text AS updated_at,
      EXISTS(SELECT 1 FROM ai_review_suggestion s JOIN ai_review_run r ON r.id=s.run_id
        WHERE r.user_id=$1 AND r.playlist_id=$2 AND r.snapshot_id=$3 AND r.purpose=$5 AND r.rubric_version=$6
        AND s.playlist_item_id=i.playlist_item_id AND s.status IN ('approved','dismissed')) AS prior_reviewed
      FROM import_item i LEFT JOIN playlist_decision d ON d.user_id=$1 AND d.playlist_id=$2 AND d.playlist_item_id=i.playlist_item_id
      WHERE i.import_id=$3 AND ($4::text[] IS NULL OR i.playlist_item_id=ANY($4)) ORDER BY i.position,i.playlist_item_id LIMIT 5001`,
        [userId, playlist, snapshot, ids, purpose, REVIEW_RUBRIC],
      )
    ).rows;
    if (
      !entries.length ||
      entries.length > 5000 ||
      (ids && ids.length !== entries.length)
    )
      throw new AppError(
        "invalid",
        "Choose 1–5,000 entries from the current imported playlist.",
      );
    const id = randomUUID();
    await tx.query(
      `INSERT INTO ai_review_run(id,user_id,playlist_id,snapshot_id,purpose,model,rubric_version,"references",state) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'queued')`,
      [
        id,
        userId,
        playlist,
        snapshot,
        purpose,
        model,
        REVIEW_RUBRIC,
        JSON.stringify(referencesForPurpose(purpose)),
      ],
    );
    // One bulk insert, with membership-specific decisions captured for later
    // conflict detection. Prior approvals/dismissals are respected on reruns.
    await tx.query(
      `INSERT INTO ai_review_suggestion(run_id,snapshot_id,playlist_item_id,base_decision,base_updated_at,status,skip_reason)
      SELECT $1,$2,x.id,x.decision,x.updated_at,CASE WHEN x.reason IS NULL THEN 'pending' ELSE 'skipped' END,x.reason
      FROM jsonb_to_recordset($3::jsonb) AS x(id text,decision text,updated_at timestamptz,reason text)`,
      [
        id,
        snapshot,
        JSON.stringify(
          entries.map((e) => ({
            id: e.playlist_item_id,
            decision: e.decision,
            updated_at: e.updated_at,
            reason:
              e.decision === "keep"
                ? "Protected entry"
                : e.prior_reviewed
                  ? "Already approved or dismissed for this purpose and snapshot"
                  : null,
          })),
        ),
      ],
    );
    await tx.query(
      "UPDATE ai_review_run SET state='complete' WHERE id=$1 AND NOT EXISTS(SELECT 1 FROM ai_review_suggestion WHERE run_id=$1 AND status='pending')",
      [id],
    );
    return { id };
  });
}

type Pending = ReviewEvidence & {
  availability: string;
  base_decision: string;
  base_updated_at: Date | null;
};
function unavailableAssessment(entry: ReviewEvidence): Assessment {
  return {
    id: entry.id,
    flag: "insufficient_evidence",
    suggestedDecision: "later",
    confidence: "low",
    explanation:
      "Video metadata was unavailable during import. This does not establish whether the video is deleted, private, or temporarily inaccessible. Check it on YouTube before deciding.",
    evidence: [],
    referenceIds: [],
  };
}

export async function runAiReviewStep(
  db: Database,
  userId: string,
  id: string,
  provider: ReviewProvider = openaiReview,
) {
  const initial = await ownedRun(db, userId, id);
  let claim: { run: Run; token: string; entries: Pending[] } | null = null;
  try {
    claim = await db.transaction(async (tx) => {
      const current = await ownedPlaylist(
        tx,
        userId,
        initial.playlist_id,
        true,
      );
      const run = await ownedRun(tx, userId, id);
      if (!["queued", "running"].includes(run.state)) return null;
      const criteria = await getReviewCriteria(tx, userId, run.playlist_id);
      if (
        legacyScope(run, criteria.title) ||
        (criteria.saved && criteria.purpose !== run.purpose)
      ) {
        await tx.query(
          "UPDATE ai_review_run SET state='paused',lease_token=NULL,lease_until=NULL,error_message='This review used earlier criteria. Stop it and start a new review with this playlist’s saved purpose.',updated_at=now() WHERE id=$1",
          [id],
        );
        return null;
      }
      if (current.active_import_id !== run.snapshot_id) {
        await tx.query(
          "UPDATE ai_review_run SET state='cancelled',lease_token=NULL,lease_until=NULL,error_message='The imported snapshot changed. Start a new review.',updated_at=now() WHERE id=$1",
          [id],
        );
        return null;
      }
      if (run.lease_token) {
        if (run.lease_until && new Date(run.lease_until).getTime() > Date.now())
          return null;
        await tx.query(
          "UPDATE ai_review_run SET state='paused',lease_token=NULL,lease_until=NULL,error_message='The last request was interrupted. Resume explicitly to retry its unfinished batch.',updated_at=now() WHERE id=$1",
          [id],
        );
        return null;
      }
      await tx.query(
        `UPDATE ai_review_suggestion s SET status='skipped',skip_reason='Decision changed or entry protected since review started'
        FROM import_item i LEFT JOIN playlist_decision d ON d.user_id=$2 AND d.playlist_id=$3 AND d.playlist_item_id=i.playlist_item_id
        WHERE s.run_id=$1 AND s.status='pending' AND i.import_id=s.snapshot_id AND i.playlist_item_id=s.playlist_item_id
        AND (d.decision='keep' OR coalesce(d.decision,'unreviewed')<>s.base_decision OR d.updated_at IS DISTINCT FROM s.base_updated_at)`,
        [id, userId, run.playlist_id],
      );
      const entries = (
        await tx.query<Pending>(
          `SELECT i.playlist_item_id AS id,left(i.title,500) AS title,left(i.description,1600) AS description,left(i.uploader,200) AS uploader,i.published_at AS "publishedAt",i.duration_seconds AS "durationSeconds",i.availability,s.base_decision,s.base_updated_at
        FROM ai_review_suggestion s JOIN import_item i ON i.import_id=s.snapshot_id AND i.playlist_item_id=s.playlist_item_id
        WHERE s.run_id=$1 AND s.status='pending' ORDER BY i.position,i.playlist_item_id LIMIT $2`,
          [id, REVIEW_BATCH_SIZE],
        )
      ).rows;
      if (!entries.length) {
        await tx.query(
          "UPDATE ai_review_run SET state='complete',updated_at=now() WHERE id=$1",
          [id],
        );
        return null;
      }
      if (entries.some((e) => e.availability === "available"))
        await reserveAiBudget(tx, userId);
      const token = randomUUID();
      await tx.query(
        "UPDATE ai_review_run SET state='running',lease_token=$2,lease_until=now()+interval '2 minutes',error_message=NULL,calls=calls+$3,updated_at=now() WHERE id=$1",
        [
          id,
          token,
          entries.some((e) => e.availability === "available") ? 1 : 0,
        ],
      );
      return { run, token, entries };
    });
    if (!claim) return;
    const { run, token, entries } = claim;
    const input: ReviewProviderInput = {
      purpose: run.purpose,
      model: run.model,
      references: run.references as ReviewReference[],
      asOf: new Date().toISOString().slice(0, 10),
      entries: entries
        .filter((e) => e.availability === "available")
        .map((e) => ({
          id: e.id,
          title: e.title,
          description: e.description,
          uploader: e.uploader,
          publishedAt: e.publishedAt,
          durationSeconds: e.durationSeconds,
        })),
    };
    const result = input.entries.length
      ? await provider(input)
      : { assessments: [], inputTokens: 0, outputTokens: 0 };
    const assessments = [
      ...validateAssessments(result.assessments, input),
      ...entries
        .filter((e) => e.availability !== "available")
        .map(unavailableAssessment),
    ];
    await db.transaction(async (tx) => {
      const current = await ownedPlaylist(tx, userId, run.playlist_id, true);
      const latest = await ownedRun(tx, userId, id);
      await tx.query(
        "UPDATE ai_review_run SET input_tokens=input_tokens+$2,output_tokens=output_tokens+$3 WHERE id=$1",
        [id, result.inputTokens, result.outputTokens],
      );
      if (
        current.active_import_id !== run.snapshot_id &&
        ["queued", "running", "paused"].includes(latest.state)
      ) {
        await tx.query(
          "UPDATE ai_review_run SET state='cancelled',lease_token=NULL,lease_until=NULL,error_message='The imported snapshot changed. Start a new review.',updated_at=now() WHERE id=$1",
          [id],
        );
        return;
      }
      if (
        latest.lease_token !== token ||
        latest.state !== "running" ||
        current.active_import_id !== run.snapshot_id
      )
        return;
      for (const a of assessments) {
        await tx.query(
          `UPDATE ai_review_suggestion s SET
          status=CASE WHEN coalesce(d.decision,'unreviewed')=s.base_decision AND d.updated_at IS NOT DISTINCT FROM s.base_updated_at AND coalesce(d.decision,'unreviewed')<>'keep' THEN 'ready' ELSE 'skipped' END,
          assessment=CASE WHEN coalesce(d.decision,'unreviewed')=s.base_decision AND d.updated_at IS NOT DISTINCT FROM s.base_updated_at AND coalesce(d.decision,'unreviewed')<>'keep' THEN $3::jsonb ELSE NULL END,
          skip_reason=CASE WHEN coalesce(d.decision,'unreviewed')<>s.base_decision OR d.updated_at IS DISTINCT FROM s.base_updated_at OR d.decision='keep' THEN 'Decision changed or entry protected during analysis' ELSE NULL END
          FROM (SELECT 1) marker LEFT JOIN playlist_decision d ON d.user_id=$4 AND d.playlist_id=$5 AND d.playlist_item_id=$2
          WHERE s.run_id=$1 AND s.playlist_item_id=$2 AND s.status='pending'`,
          [id, a.id, JSON.stringify(a), userId, run.playlist_id],
        );
      }
      await tx.query(
        `UPDATE ai_review_run SET state=CASE WHEN EXISTS(SELECT 1 FROM ai_review_suggestion WHERE run_id=$1 AND status='pending') THEN 'queued' ELSE 'complete' END,lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=$1`,
        [id],
      );
    });
  } catch (error) {
    // Fixed messages only: upstream payloads can include private prompt data.
    const message =
      error instanceof AppError
        ? error.message
        : "AI review paused after a server error. No saved decisions changed. Resume when ready.";
    await db.query(
      "UPDATE ai_review_run SET state='paused',error_message=$3,lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=$1 AND user_id=$2 AND state IN ('queued','running') AND (($4::uuid IS NULL AND lease_token IS NULL) OR lease_token=$4)",
      [id, userId, message, claim?.token || null],
    );
  }
}

export async function changeAiReview(
  db: Database,
  userId: string,
  id: string,
  action: "resume" | "cancel",
) {
  const initial = await ownedRun(db, userId, id);
  await db.transaction(async (tx) => {
    const current = await ownedPlaylist(tx, userId, initial.playlist_id, true);
    const run = await ownedRun(tx, userId, id);
    const criteria = await getReviewCriteria(tx, userId, run.playlist_id);
    if (
      action === "resume" &&
      (legacyScope(run, criteria.title) ||
        (criteria.saved && criteria.purpose !== run.purpose))
    )
      throw new AppError(
        "criteria_changed",
        "Stop this older review and start a new one with the saved playlist criteria.",
        409,
      );
    if (
      action === "resume" &&
      (run.state !== "paused" || current.active_import_id !== run.snapshot_id)
    )
      throw new AppError(
        "ai_state",
        "Only a paused review of the current snapshot can resume.",
        409,
      );
    if (
      action === "cancel" &&
      !["queued", "running", "paused"].includes(run.state)
    )
      throw new AppError("ai_state", "This review has already finished.", 409);
    await tx.query(
      "UPDATE ai_review_run SET state=$2,lease_token=NULL,lease_until=NULL,error_message=NULL,updated_at=now() WHERE id=$1",
      [id, action === "resume" ? "queued" : "cancelled"],
    );
  });
}

export async function reviewAiSuggestions(
  db: Database,
  userId: string,
  body: Record<string, unknown>,
) {
  if (
    !uuid(body.run) ||
    !["approve", "dismiss", "decide", "undo"].includes(body.action as string) ||
    !Number.isSafeInteger(body.revision)
  )
    throw new AppError("invalid", "Choose suggestions to review.");
  const chosenDecision =
    body.action === "decide" ? body.decision : undefined;
  if (
    body.action === "decide" &&
    (typeof chosenDecision !== "string" ||
      !["keep", "later", "remove"].includes(chosenDecision))
  )
    throw new AppError("invalid", "Choose Keep, Later, or Removal candidate.");
  const ids = selection(body.ids),
    action = body.action as "approve" | "dismiss" | "decide" | "undo",
    initial = await ownedRun(db, userId, body.run);
  if (action === "undo" && ids.length > 50)
    throw new AppError("invalid", "Undo supports at most 50 entries at once.");
  return db.transaction(async (tx) => {
    const current = await ownedPlaylist(tx, userId, initial.playlist_id, true);
    const criteria = await getReviewCriteria(tx, userId, initial.playlist_id);
    if (
      action === "approve" &&
      (legacyScope(initial, criteria.title) ||
        (criteria.saved && criteria.purpose !== initial.purpose))
    )
      throw new AppError(
        "criteria_changed",
        "These suggestions used different criteria or outdated review rules. Start a new review before approving them.",
        409,
      );
    if (
      current.active_import_id !== initial.snapshot_id ||
      current.review_revision !== body.revision
    )
      throw new AppError(
        "review_changed",
        "The playlist or decisions changed. Refresh suggestions before continuing.",
        409,
      );
    if (action === "undo") {
      const reviewed = (
        await tx.query<{
          playlist_item_id: string;
          base_decision: string;
          current_decision: string;
          current_updated_at: string | null;
        }>(
          `SELECT s.playlist_item_id,s.base_decision,coalesce(d.decision,'unreviewed') AS current_decision,d.updated_at::text AS current_updated_at
        FROM ai_review_suggestion s LEFT JOIN playlist_decision d ON d.user_id=$2 AND d.playlist_id=$3 AND d.playlist_item_id=s.playlist_item_id
        WHERE s.run_id=$1 AND s.playlist_item_id=ANY($4::text[]) AND s.status IN ('approved','dismissed')`,
          [initial.id, userId, initial.playlist_id, ids],
        )
      ).rows;
      if (reviewed.length !== ids.length)
        throw new AppError(
          "review_changed",
          "Those suggestions can no longer be undone. Refresh the queue.",
          409,
        );
      for (const s of reviewed) {
        let restoredAt: string | null = s.current_updated_at;
        if (s.current_decision !== s.base_decision) {
          if (s.base_decision === "unreviewed") {
            await tx.query(
              "DELETE FROM playlist_decision WHERE user_id=$1 AND playlist_id=$2 AND playlist_item_id=$3",
              [userId, initial.playlist_id, s.playlist_item_id],
            );
            restoredAt = null;
          } else {
            const restored = await tx.query<{ updated_at: string }>(
              `INSERT INTO playlist_decision(user_id,playlist_id,playlist_item_id,decision) VALUES($1,$2,$3,$4)
              ON CONFLICT(user_id,playlist_id,playlist_item_id) DO UPDATE SET decision=excluded.decision,updated_at=now()
              RETURNING updated_at::text AS updated_at`,
              [userId, initial.playlist_id, s.playlist_item_id, s.base_decision],
            );
            restoredAt = restored.rows[0]?.updated_at || null;
          }
        }
        await tx.query(
          "UPDATE ai_review_suggestion SET status='ready',reviewed_at=NULL,base_updated_at=$3::timestamptz WHERE run_id=$1 AND playlist_item_id=$2",
          [initial.id, s.playlist_item_id, restoredAt],
        );
      }
      await tx.query(
        "UPDATE library_playlist SET review_revision=review_revision+1 WHERE user_id=$1 AND youtube_id=$2",
        [userId, initial.playlist_id],
      );
      return {
        changed: ids.length,
        revision: current.review_revision + 1,
      };
    }
    const suggestions = (
      await tx.query<{
        playlist_item_id: string;
        assessment: Assessment;
        valid: boolean;
      }>(
        `SELECT s.playlist_item_id,s.assessment,
      (coalesce(d.decision,'unreviewed')<>'keep' AND coalesce(d.decision,'unreviewed')=s.base_decision AND d.updated_at IS NOT DISTINCT FROM s.base_updated_at) AS valid
      FROM ai_review_suggestion s LEFT JOIN playlist_decision d ON d.user_id=$2 AND d.playlist_id=$3 AND d.playlist_item_id=s.playlist_item_id
      WHERE s.run_id=$1 AND s.playlist_item_id=ANY($4::text[]) AND s.status='ready'`,
        [initial.id, userId, initial.playlist_id, ids],
      )
    ).rows;
    if (
      suggestions.length !== ids.length ||
      ((action === "approve" || action === "decide") &&
        suggestions.some((s) => !s.valid))
    )
      throw new AppError(
        "review_changed",
        "Some suggestions were already reviewed, protected, or changed manually. Refresh and select again.",
        409,
      );
    if (action === "approve" || action === "decide") {
      for (const s of suggestions) {
        const decision =
          action === "decide"
            ? (chosenDecision as "keep" | "later" | "remove")
            : s.assessment?.suggestedDecision;
        if (!["keep", "later", "remove"].includes(decision))
          throw new AppError(
            "ai_output",
            "This suggestion has no valid decision. Dismiss it instead.",
            409,
          );
        await tx.query(
          `INSERT INTO playlist_decision(user_id,playlist_id,playlist_item_id,decision) VALUES($1,$2,$3,$4)
          ON CONFLICT(user_id,playlist_id,playlist_item_id) DO UPDATE SET decision=excluded.decision,updated_at=now()`,
          [userId, initial.playlist_id, s.playlist_item_id, decision],
        );
      }
      await tx.query(
        "UPDATE library_playlist SET review_revision=review_revision+1 WHERE user_id=$1 AND youtube_id=$2",
        [userId, initial.playlist_id],
      );
    }
    if (action === "decide") {
      await tx.query(
        `UPDATE ai_review_suggestion SET
          status=CASE WHEN assessment->>'suggestedDecision'=$3 THEN 'approved' ELSE 'dismissed' END,
          reviewed_at=now()
        WHERE run_id=$1 AND playlist_item_id=ANY($2::text[])`,
        [initial.id, ids, chosenDecision],
      );
    } else {
      await tx.query(
        "UPDATE ai_review_suggestion SET status=$3,reviewed_at=now() WHERE run_id=$1 AND playlist_item_id=ANY($2::text[])",
        [initial.id, ids, action === "approve" ? "approved" : "dismissed"],
      );
    }
    return {
      changed: ids.length,
      revision:
        current.review_revision +
        (action === "approve" || action === "decide" ? 1 : 0),
    };
  });
}

export async function aiReviewState(
  db: Database,
  userId: string,
  playlist: string,
  options: {
    run?: string;
    page?: number;
    filter?: string;
    pageSize?: number;
  } = {},
): Promise<AiReviewState> {
  validatePlaylist(playlist);
  const page = options.page ?? 1,
    filter = options.filter || "ready",
    pageSize = options.pageSize ?? 20;
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 500 ||
    ![10, 20].includes(pageSize) ||
    ![
      "ready",
      "attention",
      "keep",
      "later",
      "remove",
      "flagged",
      "reviewed",
      "approved",
      "dismissed",
      "skipped",
      "all",
    ].includes(filter)
  )
    throw new AppError("invalid", "Invalid suggestion filter.");
  const current = await ownedPlaylist(db, userId, playlist);
  const criteria = await getReviewCriteria(db, userId, playlist);
  const runs = (
    await db.query<{
      id: string;
      created_at: string;
      state: string;
      purpose: string;
    }>(
      "SELECT id,created_at,state,purpose FROM ai_review_run WHERE user_id=$1 AND playlist_id=$2 AND snapshot_id=$3 AND created_at>now()-interval '30 days' ORDER BY created_at DESC LIMIT 20",
      [userId, playlist, current.active_import_id],
    )
  ).rows;
  const id = options.run || runs[0]?.id;
  const empty = {
    configured: reviewConfigured(),
    run: null,
    runs,
    suggestions: [],
    total: 0,
    page,
    revision: current.review_revision,
    snapshot: current.active_import_id,
    criteria,
    pageSize,
  };
  if (!id) return empty;
  const run = await ownedRun(db, userId, id);
  if (
    run.playlist_id !== playlist ||
    run.snapshot_id !== current.active_import_id
  )
    throw new AppError(
      "snapshot_changed",
      "This AI review belongs to a different imported snapshot. Refresh the workspace.",
      409,
    );
  const counts = (
    await db.query<
      Record<
        "total" | "pending" | "ready" | "approved" | "dismissed" | "skipped",
        number
      >
    >(
      `SELECT count(*)::int AS total,
    count(*) FILTER(WHERE status='pending')::int AS pending,count(*) FILTER(WHERE status='ready')::int AS ready,
    count(*) FILTER(WHERE status='approved')::int AS approved,count(*) FILTER(WHERE status='dismissed')::int AS dismissed,count(*) FILTER(WHERE status='skipped')::int AS skipped FROM ai_review_suggestion WHERE run_id=$1`,
      [id],
    )
  ).rows[0];
  const legacy_scope = legacyScope(run, criteria.title);
  const criteria_changed = criteria.saved && criteria.purpose !== run.purpose;
  const condition =
    filter === "all"
      ? "TRUE"
      : filter === "reviewed"
        ? "status IN ('approved','dismissed')"
        : filter === "attention"
          ? "status='ready' AND can_approve AND assessment->>'suggestedDecision'<>'keep'"
          : ["keep", "later", "remove"].includes(filter)
            ? "status='ready' AND can_approve AND assessment->>'suggestedDecision'=$5"
            : filter === "flagged"
              ? "status='ready' AND assessment->>'flag'<>'relevant'"
              : "status=$5";
  const order =
    filter === "attention"
      ? "CASE WHEN assessment->>'suggestedDecision'='remove' THEN 0 WHEN assessment->>'flag'='potentially_outdated' THEN 1 WHEN assessment->>'confidence'='low' THEN 2 ELSE 3 END,position,playlist_item_id"
      : filter === "keep"
        ? "CASE WHEN assessment->>'confidence'='high' THEN 0 ELSE 1 END,position,playlist_item_id"
        : "position,playlist_item_id";
  const result = (
    await db.query<{
      payload: {
        suggestions: AiReviewState["suggestions"];
        total: number;
        queues: AiRun["queues"];
      };
    }>(
      `WITH entries AS (
    SELECT s.playlist_item_id,s.status,s.skip_reason,s.assessment,
      i.title,left(i.description,600) AS description,i.uploader,i.published_at,i.added_at,i.duration_seconds,i.thumbnail,i.availability,
      i.position,i.video_id,coalesce(d.decision,'unreviewed') AS decision,
    ($7::boolean AND s.status='ready' AND coalesce(d.decision,'unreviewed')<>'keep' AND coalesce(d.decision,'unreviewed')=s.base_decision AND d.updated_at IS NOT DISTINCT FROM s.base_updated_at) AS can_approve
    FROM ai_review_suggestion s JOIN import_item i ON i.import_id=s.snapshot_id AND i.playlist_item_id=s.playlist_item_id
    LEFT JOIN playlist_decision d ON d.user_id=$2 AND d.playlist_id=$3 AND d.playlist_item_id=s.playlist_item_id
    WHERE s.run_id=$1), matched AS (SELECT * FROM entries WHERE ${condition} AND $5::text IS NOT NULL), page AS (SELECT * FROM matched ORDER BY ${order} LIMIT $6 OFFSET $4)
    SELECT json_build_object('suggestions',coalesce((SELECT json_agg(page) FROM page),'[]'::json),'total',(SELECT count(*)::int FROM matched),
      'queues',(SELECT json_build_object('attention',count(*) FILTER(WHERE can_approve AND assessment->>'suggestedDecision'<>'keep'),'keep',count(*) FILTER(WHERE can_approve AND assessment->>'suggestedDecision'='keep'),'later',count(*) FILTER(WHERE can_approve AND assessment->>'suggestedDecision'='later'),'remove',count(*) FILTER(WHERE can_approve AND assessment->>'suggestedDecision'='remove'),'blocked',count(*) FILTER(WHERE status='ready' AND NOT can_approve)) FROM entries)) AS payload`,
      [
        id,
        userId,
        playlist,
        (page - 1) * pageSize,
        filter,
        pageSize,
        !legacy_scope && !criteria_changed,
      ],
    )
  ).rows[0].payload;
  return {
    ...empty,
    ...result,
    run: {
      id: run.id,
      snapshot_id: run.snapshot_id,
      purpose: run.purpose,
      model: run.model,
      state: run.state,
      error_message: run.error_message,
      created_at: run.created_at,
      references: run.references,
      calls: run.calls,
      input_tokens: run.input_tokens,
      output_tokens: run.output_tokens,
      criteria_changed,
      legacy_scope,
      queues: result.queues,
      ...counts,
    },
  };
}
