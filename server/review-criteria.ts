import { randomUUID } from "node:crypto";
import {
  purposeForPlaylist,
  type ReviewCriteria,
  type CriteriaScan,
} from "../lib/ai-review";
import type { Database } from "./db";
import { AppError } from "./errors";
import { reserveAiBudget } from "./ai-budget";
import {
  openaiCriteria,
  validateCriteria,
  type CriteriaProvider,
} from "./criteria-provider";

function validPlaylist(value: unknown): asserts value is string {
  if (typeof value !== "string" || !/^[\w-]{10,150}$/.test(value))
    throw new AppError("invalid", "Choose a valid playlist.");
}
export async function criteriaRow(
  db: Database,
  userId: string,
  playlist: string,
  lock = false,
) {
  validPlaylist(playlist);
  const row = (
    await db.query<{
      title: string;
      review_purpose: string | null;
      purpose_revision: number;
      active_import_id: string | null;
      criteria_scan_token: string | null;
      criteria_scan_until: Date | null;
    }>(
      `SELECT title,review_purpose,purpose_revision,active_import_id,criteria_scan_token,criteria_scan_until FROM library_playlist WHERE user_id=$1 AND youtube_id=$2${lock ? " FOR UPDATE" : ""}`,
      [userId, playlist],
    )
  ).rows[0];
  if (!row) throw new AppError("not_found", "Playlist not found.", 404);
  return row;
}
export async function getReviewCriteria(
  db: Database,
  userId: string,
  playlist: string,
): Promise<ReviewCriteria> {
  const row = await criteriaRow(db, userId, playlist);
  return {
    title: row.title,
    purpose: row.review_purpose || purposeForPlaylist(row.title),
    revision: row.purpose_revision,
    saved: !!row.review_purpose,
  };
}
export async function writeReviewPurpose(
  db: Database,
  userId: string,
  playlist: string,
  purpose: unknown,
  revision: unknown,
) {
  if (
    typeof purpose !== "string" ||
    purpose.trim().length < 20 ||
    purpose.length > 1500 ||
    !Number.isSafeInteger(revision)
  )
    throw new AppError(
      "invalid",
      "Describe the playlist purpose in 20–1,500 characters.",
    );
  const row = await criteriaRow(db, userId, playlist, true);
  if (row.purpose_revision !== revision)
    throw new AppError(
      "criteria_changed",
      "This playlist's criteria changed in another window. Refresh before saving or starting a review.",
      409,
    );
  const value = purpose.trim();
  if (row.review_purpose !== value)
    await db.query(
      "UPDATE library_playlist SET review_purpose=$3,purpose_revision=purpose_revision+1 WHERE user_id=$1 AND youtube_id=$2",
      [userId, playlist, value],
    );
  return getReviewCriteria(db, userId, playlist);
}
export async function saveReviewPurpose(
  db: Database,
  userId: string,
  body: Record<string, unknown>,
) {
  validPlaylist(body.playlist);
  const playlist = body.playlist;
  return db.transaction(async (tx) => {
    await criteriaRow(tx, userId, playlist, true);
    if (
      (
        await tx.query(
          "SELECT id FROM ai_review_run WHERE user_id=$1 AND playlist_id=$2 AND state IN ('queued','running','paused')",
          [userId, playlist],
        )
      ).rows.length
    )
      throw new AppError(
        "ai_active",
        "Stop the running review before changing its criteria.",
        409,
      );
    return writeReviewPurpose(
      tx,
      userId,
      playlist,
      body.purpose,
      body.purposeRevision,
    );
  });
}
export async function scanReviewCriteria(
  db: Database,
  userId: string,
  body: Record<string, unknown>,
  provider: CriteriaProvider = openaiCriteria,
): Promise<CriteriaScan> {
  validPlaylist(body.playlist);
  if (
    body.purpose !== undefined &&
    (typeof body.purpose !== "string" || body.purpose.length > 1500)
  )
    throw new AppError("invalid", "Purpose must be at most 1,500 characters.");
  const playlist = body.playlist,
    token = randomUUID();
  const claim = await db.transaction(async (tx) => {
    const row = await criteriaRow(tx, userId, playlist, true);
    if (
      !row.active_import_id ||
      body.snapshot !== row.active_import_id ||
      body.purposeRevision !== row.purpose_revision
    )
      throw new AppError(
        "criteria_changed",
        "Refresh this playlist before scanning its criteria.",
        409,
      );
    if (
      row.criteria_scan_until &&
      new Date(row.criteria_scan_until).getTime() > Date.now()
    )
      throw new AppError(
        "ai_active",
        "A criteria scan is already in progress. Wait for it to finish.",
        409,
      );
    const entries = (
      await tx.query<{
        title: string;
        description: string;
        uploader: string;
        eligible: number;
      }>(
        `WITH eligible AS (
        SELECT i.*,row_number() OVER(ORDER BY i.position,i.playlist_item_id)-1 AS n,count(*) OVER()::int AS eligible
        FROM import_item i LEFT JOIN playlist_decision d ON d.user_id=$2 AND d.playlist_id=$3 AND d.playlist_item_id=i.playlist_item_id
        WHERE i.import_id=$1 AND i.availability='available' AND coalesce(d.decision,'unreviewed')<>'keep'
      ), buckets AS (SELECT *,floor(n*24.0/eligible) AS bucket FROM eligible)
      SELECT DISTINCT ON(bucket) left(title,300) AS title,left(description,400) AS description,left(uploader,120) AS uploader,eligible FROM buckets ORDER BY bucket,n`,
        [row.active_import_id, userId, playlist],
      )
    ).rows;
    if (!entries.length)
      throw new AppError(
        "no_evidence",
        "There are no unprotected entries with available metadata to scan. Write your criteria manually or unprotect the entries you want included.",
      );
    await reserveAiBudget(tx, userId);
    await tx.query(
      "UPDATE library_playlist SET criteria_scan_token=$3,criteria_scan_until=now()+interval '2 minutes' WHERE user_id=$1 AND youtube_id=$2",
      [userId, playlist, token],
    );
    return { row, entries };
  });
  try {
    const result = validateCriteria(
      await provider({
        title: claim.row.title,
        currentPurpose:
          typeof body.purpose === "string"
            ? body.purpose
            : claim.row.review_purpose || "No purpose has been chosen yet.",
        entries: claim.entries.map(({ title, description, uploader }) => ({
          title,
          description,
          uploader,
        })),
      }),
    );
    const latest = await criteriaRow(db, userId, playlist);
    if (
      latest.active_import_id !== claim.row.active_import_id ||
      latest.purpose_revision !== claim.row.purpose_revision ||
      latest.criteria_scan_token !== token
    )
      throw new AppError(
        "criteria_changed",
        "The playlist or criteria changed during this scan. Scan again using the current version.",
        409,
      );
    return {
      ...result,
      sampled: claim.entries.length,
      eligible: claim.entries[0].eligible,
      revision: claim.row.purpose_revision,
    };
  } finally {
    await db.query(
      "UPDATE library_playlist SET criteria_scan_token=NULL,criteria_scan_until=NULL WHERE user_id=$1 AND youtube_id=$2 AND criteria_scan_token=$3",
      [userId, playlist, token],
    );
  }
}
