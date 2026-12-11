import { randomUUID } from "node:crypto";
import {
  estimateCopyQuota,
  MAX_PLAN_ITEMS,
  PLAYLIST_CREATE_QUOTA,
  PLAYLIST_ITEM_INSERT_QUOTA,
  type ChangeOperationRow,
  type ChangePlanStateResponse,
  type ChangePlanSummary,
  type CopySourcePreset,
  type PlanPrivacy,
} from "../lib/change-plans";
import type { Database } from "./db";
import { AppError } from "./errors";
import {
  googleAccount,
  googleWriteAccount,
  userWriteScope,
  writeQuotaStatus,
  type YouTubeClient,
} from "./youtube";

type PlanRow = ChangePlanSummary & {
  user_id: string;
  account_id: string;
  destination_etag: string | null;
  verify_next_page_token: string | null;
  lease_token: string | null;
  lease_until: Date | null;
};

const uuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

function validatePlaylist(value: unknown): asserts value is string {
  if (typeof value !== "string" || !/^[\w-]{10,150}$/.test(value))
    throw new AppError("invalid", "Choose a valid playlist.");
}

async function ownedPlaylist(
  db: Database,
  userId: string,
  playlist: string,
  lock = false,
) {
  const row = (
    await db.query<{ active_import_id: string | null; title: string }>(
      `SELECT active_import_id,title FROM library_playlist WHERE user_id=$1 AND youtube_id=$2${lock ? " FOR UPDATE" : ""}`,
      [userId, playlist],
    )
  ).rows[0];
  if (!row) throw new AppError("not_found", "Playlist not found.", 404);
  return row;
}

async function ownedPlan(db: Database, userId: string, id: string, lock = false) {
  if (!uuid(id)) throw new AppError("invalid", "Choose a valid change plan.");
  const row = (
    await db.query<PlanRow>(
      `SELECT * FROM change_plan WHERE id=$1 AND user_id=$2${lock ? " FOR UPDATE" : ""}`,
      [id, userId],
    )
  ).rows[0];
  if (!row) throw new AppError("not_found", "Change plan not found.", 404);
  return row;
}

export async function createCopyDraft(
  db: Database,
  userId: string,
  body: Record<string, unknown>,
) {
  validatePlaylist(body.playlist);
  if (!uuid(body.snapshot))
    throw new AppError("invalid", "Reload the playlist before creating a plan.");
  const source = body.source as CopySourcePreset;
  if (!["keep", "keep_and_later", "selected"].includes(source))
    throw new AppError("invalid", "Choose which entries to copy.");
  const privacy: PlanPrivacy =
    body.privacy === "unlisted" ? "unlisted" : "private";
  if (
    body.privacy !== undefined &&
    body.privacy !== "private" &&
    body.privacy !== "unlisted"
  )
    throw new AppError(
      "invalid",
      "Destination playlists can be private or unlisted.",
    );
  if (
    typeof body.title !== "string" ||
    !body.title.trim().length ||
    body.title.trim().length > 150
  )
    throw new AppError(
      "invalid",
      "Enter a destination playlist title (1–150 characters).",
    );
  if (
    body.description !== undefined &&
    (typeof body.description !== "string" || body.description.length > 5000)
  )
    throw new AppError(
      "invalid",
      "Playlist description must be 5,000 characters or fewer.",
    );

  let selectedIds: string[] | null = null;
  if (source === "selected") {
    if (
      !Array.isArray(body.ids) ||
      !body.ids.length ||
      body.ids.length > MAX_PLAN_ITEMS ||
      body.ids.some((id) => typeof id !== "string" || !id.length || id.length > 512)
    )
      throw new AppError(
        "invalid",
        `Select between 1 and ${MAX_PLAN_ITEMS} entries to copy.`,
      );
    selectedIds = [...new Set(body.ids as string[])];
  }

  const playlist = body.playlist;
  const snapshot = body.snapshot;
  const title = body.title.trim();
  const description =
    typeof body.description === "string" ? body.description.trim() : "";

  return db.transaction(async (tx) => {
    const current = await ownedPlaylist(tx, userId, playlist, true);
    if (current.active_import_id !== snapshot)
      throw new AppError(
        "snapshot_changed",
        "This playlist has a newer import. Reload before creating a copy plan.",
        409,
      );
    const account = await googleAccount(tx, userId);

    const filterClause =
      source === "keep"
        ? "coalesce(d.decision,'unreviewed')='keep'"
        : source === "keep_and_later"
          ? "coalesce(d.decision,'unreviewed') IN ('keep','later')"
          : "i.playlist_item_id=ANY($4::text[])";

    const rows = (
      await tx.query<{
        playlist_item_id: string;
        video_id: string | null;
        title: string;
        position: number;
        decision: string;
      }>(
        `SELECT i.playlist_item_id,i.video_id,i.title,i.position,coalesce(d.decision,'unreviewed') AS decision
         FROM import_item i
         LEFT JOIN playlist_decision d
           ON d.user_id=$1 AND d.playlist_id=$2 AND d.playlist_item_id=i.playlist_item_id
         WHERE i.import_id=$3 AND ${filterClause}
         ORDER BY i.position ASC, i.playlist_item_id ASC
         LIMIT ${MAX_PLAN_ITEMS + 1}`,
        source === "selected"
          ? [userId, playlist, snapshot, selectedIds]
          : [userId, playlist, snapshot],
      )
    ).rows;

    if (selectedIds && rows.length !== selectedIds.length)
      throw new AppError(
        "snapshot_changed",
        "Some selected entries are not in the current snapshot. Reload and select again.",
        409,
      );

    const copyable = rows.filter(
      (r): r is typeof r & { video_id: string } =>
        typeof r.video_id === "string" && r.video_id.trim().length > 0,
    );
    const skippedCount = rows.length - copyable.length;

    if (!copyable.length)
      throw new AppError(
        "invalid",
        source === "keep"
          ? "Mark at least one available entry as Keep / protect before building a copy plan."
          : "No copyable entries with valid YouTube video IDs matched this selection.",
      );
    if (copyable.length > MAX_PLAN_ITEMS)
      throw new AppError(
        "invalid",
        `Copy plans support at most ${MAX_PLAN_ITEMS.toLocaleString()} entries at once.`,
      );

    // Replace any unapproved draft for this playlist so the preview stays clean.
    await tx.query(
      "UPDATE change_plan SET state='cancelled',updated_at=now() WHERE user_id=$1 AND source_playlist_id=$2 AND state='draft'",
      [userId, playlist],
    );

    const id = randomUUID();
    const estimatedQuota = estimateCopyQuota(copyable.length);
    await tx.query(
      `INSERT INTO change_plan(
        id,user_id,source_playlist_id,snapshot_id,account_id,kind,state,
        destination_title,destination_description,destination_privacy,
        estimated_quota,total_items,skipped_items
      ) VALUES($1,$2,$3,$4,$5,'copy_new_playlist','draft',$6,$7,$8,$9,$10,$11)`,
      [
        id,
        userId,
        playlist,
        snapshot,
        account.id,
        title,
        description,
        privacy,
        estimatedQuota,
        copyable.length,
        skippedCount,
      ],
    );

    await tx.query(
      `INSERT INTO change_operation(plan_id,seq,source_playlist_item_id,video_id,title,position,source_decision)
       SELECT $1,x.seq,x.source_playlist_item_id,x.video_id,x.title,x.position,x.source_decision
       FROM jsonb_to_recordset($2::jsonb) AS x(
         seq integer,source_playlist_item_id text,video_id text,title text,position integer,source_decision text
       )`,
      [
        id,
        JSON.stringify(
          copyable.map((item, seq) => ({
            seq,
            source_playlist_item_id: item.playlist_item_id,
            video_id: item.video_id,
            title: item.title,
            position: item.position,
            source_decision: item.decision,
          })),
        ),
      ],
    );

    return {
      id,
      totalItems: copyable.length,
      skippedItems: skippedCount,
      estimatedQuota,
    };
  });
}

export async function approveChangePlan(
  db: Database,
  userId: string,
  planId: string,
) {
  const initial = await ownedPlan(db, userId, planId);
  return db.transaction(async (tx) => {
    const current = await ownedPlaylist(
      tx,
      userId,
      initial.source_playlist_id,
      true,
    );
    const plan = await ownedPlan(tx, userId, planId, true);
    if (plan.state !== "draft")
      throw new AppError(
        "plan_state",
        "Only a preview draft can be approved.",
        409,
      );
    if (current.active_import_id !== plan.snapshot_id)
      throw new AppError(
        "snapshot_changed",
        "This playlist has a newer import. Create a fresh preview draft before applying.",
        409,
      );
    const active = await tx.query(
      "SELECT id FROM change_plan WHERE user_id=$1 AND source_playlist_id=$2 AND state IN ('queued','running','paused','verifying')",
      [userId, plan.source_playlist_id],
    );
    if (active.rows.length)
      throw new AppError(
        "plan_active",
        "Finish or cancel the active change plan for this playlist before starting another.",
        409,
      );
    const account = await googleWriteAccount(tx, userId);
    await tx.query(
      `UPDATE change_plan
       SET state='queued',account_id=$2,approved_at=now(),error_code=NULL,error_message=NULL,updated_at=now()
       WHERE id=$1`,
      [plan.id, account.id],
    );
    return { id: plan.id, state: "queued" as const };
  });
}

export async function changePlanAction(
  db: Database,
  userId: string,
  planId: string,
  action: "resume" | "cancel",
) {
  const initial = await ownedPlan(db, userId, planId);
  await db.transaction(async (tx) => {
    await ownedPlaylist(tx, userId, initial.source_playlist_id, true);
    const plan = await ownedPlan(tx, userId, planId, true);
    if (action === "resume") {
      if (plan.state !== "paused")
        throw new AppError(
          "plan_state",
          "Only a paused change plan can be resumed.",
          409,
        );
      const account = await googleWriteAccount(tx, userId);
      await tx.query(
        `UPDATE change_plan
         SET state='queued',account_id=$2,lease_token=NULL,lease_until=NULL,error_code=NULL,error_message=NULL,updated_at=now()
         WHERE id=$1`,
        [plan.id, account.id],
      );
    } else {
      if (
        !["draft", "queued", "running", "paused", "verifying"].includes(
          plan.state,
        )
      )
        throw new AppError(
          "plan_state",
          "This change plan has already finished.",
          409,
        );
      await tx.query(
        `UPDATE change_plan
         SET state='cancelled',lease_token=NULL,lease_until=NULL,updated_at=now()
         WHERE id=$1`,
        [plan.id],
      );
    }
  });
}

async function listDestinationItems(
  youtube: YouTubeClient,
  destinationPlaylistId: string,
) {
  const items: Array<{ id: string; videoId: string | null }> = [];
  const seenTokens = new Set<string>();
  let pageToken: string | undefined;
  for (let i = 0; i < 200; i++) {
    const params: Record<string, string> = {
      part: "snippet,contentDetails",
      playlistId: destinationPlaylistId,
      maxResults: "50",
    };
    if (pageToken) params.pageToken = pageToken;
    const page = await youtube.get("playlistItems", params);
    for (const item of page.items) {
      items.push({
        id: item.id,
        videoId:
          item.contentDetails?.videoId ||
          item.snippet?.resourceId?.videoId ||
          null,
      });
    }
    if (!page.nextPageToken || seenTokens.has(page.nextPageToken)) break;
    seenTokens.add(page.nextPageToken);
    pageToken = page.nextPageToken;
  }
  return items;
}

const ITEMS_PER_STEP = 3;

export async function runChangePlanStep(
  db: Database,
  userId: string,
  planId: string,
  makeClient: (plan: PlanRow) => YouTubeClient,
) {
  const lease = randomUUID();
  const claim = await db.query<PlanRow>(
    `UPDATE change_plan
     SET state=CASE WHEN state='verifying' THEN 'verifying' ELSE 'running' END,
         lease_token=$3,lease_until=now()+interval '90 seconds',
         error_code=NULL,error_message=NULL,updated_at=now()
     WHERE id=$1 AND user_id=$2
       AND state IN ('queued','running','verifying')
       AND (lease_until IS NULL OR lease_until<now())
     RETURNING *`,
    [planId, userId, lease],
  );
  let plan = claim.rows[0];
  if (!plan) return;

  const pausePlan = async (code: string, message: string) => {
    await db.query(
      `UPDATE change_plan
       SET state='paused',error_code=$3,error_message=$4,lease_token=NULL,lease_until=NULL,updated_at=now()
       WHERE id=$1 AND user_id=$2 AND lease_token=$5 AND state IN ('running','verifying')`,
      [plan.id, userId, code, message, lease],
    );
  };

  try {
    const youtube = makeClient(plan);
    if (!youtube.post) {
      throw new AppError(
        "internal",
        "YouTube write client is unavailable.",
        500,
      );
    }

    // Phase A: Create the destination playlist once and persist its ID immediately.
    if (!plan.destination_playlist_id) {
      const created = await youtube.post(
        "playlists",
        { part: "snippet,status" },
        {
          snippet: {
            title: plan.destination_title,
            description: plan.destination_description,
          },
          status: { privacyStatus: plan.destination_privacy },
        },
        PLAYLIST_CREATE_QUOTA,
      );
      await db.transaction(async (tx) => {
        const latest = await ownedPlan(tx, userId, plan.id, true);
        if (latest.lease_token !== lease) {
          // Record the created playlist ID even if cancelled mid-flight so the user can see it.
          await tx.query(
            `UPDATE change_plan
             SET destination_playlist_id=coalesce(destination_playlist_id,$2),
                 destination_etag=coalesce(destination_etag,$3),
                 quota_used=quota_used+$4,updated_at=now()
             WHERE id=$1`,
            [plan.id, created.id, created.etag || null, PLAYLIST_CREATE_QUOTA],
          );
          return;
        }
        await tx.query(
          `UPDATE change_plan
           SET destination_playlist_id=$2,destination_etag=$3,
               quota_used=quota_used+$4,
               state=CASE WHEN state='running' THEN 'queued' ELSE state END,
               lease_token=NULL,lease_until=NULL,updated_at=now()
           WHERE id=$1`,
          [plan.id, created.id, created.etag || null, PLAYLIST_CREATE_QUOTA],
        );
      });
      return;
    }

    // Phase D: Verify destination playlist membership in paginated 50-item reads.
    if (plan.state === "verifying") {
      const params: Record<string, string> = {
        part: "id",
        playlistId: plan.destination_playlist_id,
        maxResults: "50",
      };
      if (plan.verify_next_page_token)
        params.pageToken = plan.verify_next_page_token;
      const page = await youtube.get("playlistItems", params);
      const nextToken = page.nextPageToken || null;
      const ids = page.items.map((item) => item.id);

      await db.transaction(async (tx) => {
        const latest = await ownedPlan(tx, userId, plan.id, true);
        if (latest.lease_token !== lease || latest.state !== "verifying")
          return;
        if (ids.length) {
          await tx.query(
            `UPDATE change_operation SET verified=true,updated_at=now()
             WHERE plan_id=$1 AND status='succeeded' AND destination_playlist_item_id=ANY($2::text[])`,
            [plan.id, ids],
          );
        }
        const counts = (
          await tx.query<{
            verified_count: number;
            succeeded_count: number;
            failed_count: number;
          }>(
            `SELECT
              count(*) FILTER(WHERE verified)::int AS verified_count,
              count(*) FILTER(WHERE status='succeeded')::int AS succeeded_count,
              count(*) FILTER(WHERE status='failed')::int AS failed_count
             FROM change_operation WHERE plan_id=$1`,
            [plan.id],
          )
        ).rows[0];
        if (nextToken && nextToken !== plan.verify_next_page_token) {
          await tx.query(
            `UPDATE change_plan
             SET verified_items=$2,verify_next_page_token=$3,quota_used=quota_used+1,
                 lease_token=NULL,lease_until=NULL,updated_at=now()
             WHERE id=$1`,
            [plan.id, counts.verified_count, nextToken],
          );
        } else {
          const allVerified =
            counts.verified_count >= counts.succeeded_count &&
            counts.failed_count === 0;
          const mismatch =
            counts.verified_count < counts.succeeded_count
              ? `Verified ${counts.verified_count} of ${counts.succeeded_count} copied entries on YouTube.`
              : null;
          await tx.query(
            `UPDATE change_plan
             SET state=$2,verified_items=$3,verify_next_page_token=NULL,quota_used=quota_used+1,
                 error_code=$4,error_message=$5,
                 lease_token=NULL,lease_until=NULL,updated_at=now(),completed_at=now()
             WHERE id=$1`,
            [
              plan.id,
              allVerified ? "complete" : "partial",
              counts.verified_count,
              mismatch ? "verify_mismatch" : null,
              mismatch,
            ],
          );
        }
      });
      return;
    }

    // Phase B: Reconcile any uncertain operation before performing new writes.
    const uncertainRow = (
      await db.query<ChangeOperationRow>(
        "SELECT * FROM change_operation WHERE plan_id=$1 AND status='uncertain' ORDER BY seq ASC LIMIT 1",
        [plan.id],
      )
    ).rows[0];

    let retryAbsentOp: ChangeOperationRow | null = null;
    if (uncertainRow) {
      const destItems = await listDestinationItems(
        youtube,
        plan.destination_playlist_id,
      );
      const claimed = new Set(
        (
          await db.query<{ destination_playlist_item_id: string }>(
            "SELECT destination_playlist_item_id FROM change_operation WHERE plan_id=$1 AND status='succeeded' AND destination_playlist_item_id IS NOT NULL",
            [plan.id],
          )
        ).rows.map((r) => r.destination_playlist_item_id),
      );
      const match = destItems.find(
        (d) => d.videoId === uncertainRow.video_id && !claimed.has(d.id),
      );
      if (match) {
        await db.transaction(async (tx) => {
          const latest = await ownedPlan(tx, userId, plan.id, true);
          if (latest.lease_token !== lease || latest.state !== "running")
            return;
          await tx.query(
            `UPDATE change_operation
             SET status='succeeded',destination_playlist_item_id=$3,error_code=NULL,error_message=NULL,updated_at=now()
             WHERE plan_id=$1 AND seq=$2 AND status='uncertain'`,
            [plan.id, uncertainRow.seq, match.id],
          );
          await tx.query(
            `UPDATE change_plan
             SET completed_items=(SELECT count(*)::int FROM change_operation WHERE plan_id=$1 AND status='succeeded'),
                 state='queued',lease_token=NULL,lease_until=NULL,updated_at=now()
             WHERE id=$1`,
            [plan.id],
          );
        });
        return;
      }
      if (uncertainRow.attempts >= 3) {
        await db.transaction(async (tx) => {
          const latest = await ownedPlan(tx, userId, plan.id, true);
          if (latest.lease_token !== lease || latest.state !== "running")
            return;
          await tx.query(
            `UPDATE change_operation
             SET status='failed',error_code='uncertain',error_message='Could not confirm insertion after multiple attempts.',updated_at=now()
             WHERE plan_id=$1 AND seq=$2`,
            [plan.id, uncertainRow.seq],
          );
          await tx.query(
            `UPDATE change_plan
             SET failed_items=(SELECT count(*)::int FROM change_operation WHERE plan_id=$1 AND status='failed'),
                 state='queued',lease_token=NULL,lease_until=NULL,updated_at=now()
             WHERE id=$1`,
            [plan.id],
          );
        });
        return;
      }
      retryAbsentOp = uncertainRow;
    }

    // Phase C: Insert up to ITEMS_PER_STEP items sequentially, checkpointing each item.
    for (let i = 0; i < ITEMS_PER_STEP; i++) {
      const nextOp = await db.transaction(async (tx) => {
        const latest = await ownedPlan(tx, userId, plan.id, true);
        if (latest.lease_token !== lease || latest.state !== "running")
          return "stopped" as const;

        if (i === 0 && retryAbsentOp) {
          const updated = (
            await tx.query<ChangeOperationRow>(
              `UPDATE change_operation SET attempts=attempts+1,updated_at=now()
               WHERE plan_id=$1 AND seq=$2 AND status='uncertain' RETURNING *`,
              [plan.id, retryAbsentOp.seq],
            )
          ).rows[0];
          return updated || null;
        }

        const pending = (
          await tx.query<ChangeOperationRow>(
            "SELECT * FROM change_operation WHERE plan_id=$1 AND status='pending' ORDER BY seq ASC LIMIT 1",
            [plan.id],
          )
        ).rows[0];
        if (!pending) {
          await tx.query(
            `UPDATE change_plan
             SET state='verifying',verify_next_page_token=NULL,
                 verified_items=(SELECT count(*)::int FROM change_operation WHERE plan_id=$1 AND verified),
                 lease_token=NULL,lease_until=NULL,updated_at=now()
             WHERE id=$1`,
            [plan.id],
          );
          return "done" as const;
        }
        const marked = (
          await tx.query<ChangeOperationRow>(
            `UPDATE change_operation SET status='uncertain',attempts=attempts+1,updated_at=now()
             WHERE plan_id=$1 AND seq=$2 AND status='pending' RETURNING *`,
            [plan.id, pending.seq],
          )
        ).rows[0];
        return marked || null;
      });

      if (nextOp === "stopped" || nextOp === "done" || !nextOp) return;

      try {
        const inserted = await youtube.post(
          "playlistItems",
          { part: "snippet" },
          {
            snippet: {
              playlistId: plan.destination_playlist_id,
              resourceId: {
                kind: "youtube#video",
                videoId: nextOp.video_id,
              },
            },
          },
          PLAYLIST_ITEM_INSERT_QUOTA,
        );

        await db.transaction(async (tx) => {
          await tx.query(
            `UPDATE change_operation
             SET status='succeeded',destination_playlist_item_id=$3,error_code=NULL,error_message=NULL,updated_at=now()
             WHERE plan_id=$1 AND seq=$2`,
            [plan.id, nextOp.seq, inserted.id],
          );
          await tx.query(
            `UPDATE change_plan
             SET completed_items=(SELECT count(*)::int FROM change_operation WHERE plan_id=$1 AND status='succeeded'),
                 quota_used=quota_used+$2,updated_at=now()
             WHERE id=$1`,
            [plan.id, PLAYLIST_ITEM_INSERT_QUOTA],
          );
        });
      } catch (itemError) {
        if (itemError instanceof AppError && itemError.code === "item_failed") {
          await db.transaction(async (tx) => {
            await tx.query(
              `UPDATE change_operation
               SET status='failed',error_code=$3,error_message=$4,updated_at=now()
               WHERE plan_id=$1 AND seq=$2`,
              [plan.id, nextOp.seq, itemError.code, itemError.message],
            );
            await tx.query(
              `UPDATE change_plan
               SET failed_items=(SELECT count(*)::int FROM change_operation WHERE plan_id=$1 AND status='failed'),
                   quota_used=quota_used+$2,updated_at=now()
               WHERE id=$1`,
              [plan.id, PLAYLIST_ITEM_INSERT_QUOTA],
            );
          });
          continue;
        }
        // If error definitely happened before insert succeeded (quota/reconnect/write_scope),
        // return op to pending so resume picks it up cleanly without extra list reads.
        if (
          itemError instanceof AppError &&
          ["quota", "reconnect", "write_scope"].includes(itemError.code)
        ) {
          await db.query(
            `UPDATE change_operation
             SET status='pending',attempts=GREATEST(attempts-1,0),updated_at=now()
             WHERE plan_id=$1 AND seq=$2 AND status='uncertain'`,
            [plan.id, nextOp.seq],
          );
        }
        throw itemError;
      }
    }

    // Release lease so the next step (or worker) continues cleanly.
    await db.query(
      `UPDATE change_plan
       SET state='queued',lease_token=NULL,lease_until=NULL,updated_at=now()
       WHERE id=$1 AND user_id=$2 AND lease_token=$3 AND state='running'`,
      [plan.id, userId, lease],
    );
  } catch (error) {
    const safe =
      error instanceof AppError
        ? error
        : new AppError(
            "uncertain",
            "The copy operation was interrupted. Progress is saved; resume to reconcile and continue safely.",
            502,
          );
    await pausePlan(safe.code, safe.message);
  }
}

export async function changePlanState(
  db: Database,
  userId: string,
  playlist: string,
  options: { plan?: string; status?: string; page?: number } = {},
): Promise<ChangePlanStateResponse> {
  validatePlaylist(playlist);
  await ownedPlaylist(db, userId, playlist);
  const page = options.page ?? 1;
  const status = options.status || "all";
  const pageSize = 25;
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 500 ||
    !["all", "pending", "uncertain", "succeeded", "failed", "skipped"].includes(
      status,
    )
  )
    throw new AppError("invalid", "Invalid change plan filter.");

  const [hasWriteScope, quota, plansResult] = await Promise.all([
    userWriteScope(db, userId),
    writeQuotaStatus(db, userId),
    db.query<ChangePlanStateResponse["plans"][number]>(
      `SELECT id,state,destination_title,destination_privacy,destination_playlist_id,
              total_items,completed_items,failed_items,verified_items,created_at
       FROM change_plan
       WHERE user_id=$1 AND source_playlist_id=$2
       ORDER BY created_at DESC LIMIT 20`,
      [userId, playlist],
    ),
  ]);

  const plans = plansResult.rows;
  const selectedId =
    options.plan ||
    plans.find((p) =>
      ["draft", "queued", "running", "paused", "verifying"].includes(p.state),
    )?.id ||
    plans[0]?.id;

  const empty: ChangePlanStateResponse = {
    hasWriteScope,
    quota,
    plan: null,
    plans,
    operations: [],
    totalOperations: 0,
    page,
    pageSize,
    counts: {
      all: 0,
      pending: 0,
      uncertain: 0,
      succeeded: 0,
      failed: 0,
      skipped: 0,
    },
  };
  if (!selectedId) return empty;
  const plan = await ownedPlan(db, userId, selectedId);
  if (plan.source_playlist_id !== playlist)
    throw new AppError("not_found", "Change plan not found.", 404);

  const [countsResult, opsResult] = await Promise.all([
    db.query<ChangePlanStateResponse["counts"]>(
      `SELECT
        count(*)::int AS all,
        count(*) FILTER(WHERE status='pending')::int AS pending,
        count(*) FILTER(WHERE status='uncertain')::int AS uncertain,
        count(*) FILTER(WHERE status='succeeded')::int AS succeeded,
        count(*) FILTER(WHERE status='failed')::int AS failed,
        count(*) FILTER(WHERE status='skipped')::int AS skipped
       FROM change_operation WHERE plan_id=$1`,
      [plan.id],
    ),
    db.query<ChangeOperationRow>(
      `SELECT o.seq,o.source_playlist_item_id,o.video_id,o.title,o.position,o.source_decision,
              o.status,o.destination_playlist_item_id,o.verified,o.attempts,o.error_code,o.error_message,
              i.thumbnail,coalesce(i.uploader,'') AS uploader,i.duration_seconds
       FROM change_operation o
       LEFT JOIN import_item i
         ON i.import_id=$2 AND i.playlist_item_id=o.source_playlist_item_id
       WHERE o.plan_id=$1 AND ($3='all' OR o.status=$3)
       ORDER BY o.seq ASC
       LIMIT $4 OFFSET $5`,
      [plan.id, plan.snapshot_id, status, pageSize, (page - 1) * pageSize],
    ),
  ]);

  const counts = countsResult.rows[0] || empty.counts;
  const totalOperations =
    status === "all"
      ? counts.all
      : counts[status as keyof typeof counts] || 0;

  return {
    hasWriteScope,
    quota,
    plan: {
      id: plan.id,
      source_playlist_id: plan.source_playlist_id,
      snapshot_id: plan.snapshot_id,
      kind: plan.kind,
      state: plan.state,
      destination_title: plan.destination_title,
      destination_description: plan.destination_description,
      destination_privacy: plan.destination_privacy,
      destination_playlist_id: plan.destination_playlist_id,
      estimated_quota: plan.estimated_quota,
      quota_used: plan.quota_used,
      total_items: plan.total_items,
      completed_items: plan.completed_items,
      failed_items: plan.failed_items,
      skipped_items: plan.skipped_items,
      verified_items: plan.verified_items,
      error_code: plan.error_code,
      error_message: plan.error_message,
      approved_at: plan.approved_at,
      created_at: plan.created_at,
      updated_at: plan.updated_at,
      completed_at: plan.completed_at,
    },
    plans,
    operations: opsResult.rows,
    totalOperations,
    page,
    pageSize,
    counts,
  };
}
