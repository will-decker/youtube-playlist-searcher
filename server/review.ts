import { decisionLabels, type Decision } from "../lib/library-review";
import type { Database } from "./db";
import { AppError } from "./errors";

export async function saveDecisions(
  db: Database,
  userId: string,
  body: Record<string, unknown>,
) {
  const { playlist, snapshot, revision, decision } = body;
  if (
    typeof playlist !== "string" ||
    !/^[\w-]{10,150}$/.test(playlist) ||
    typeof snapshot !== "string" ||
    !/^[0-9a-f-]{36}$/.test(snapshot) ||
    typeof revision !== "number" ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    typeof decision !== "string" ||
    !Object.hasOwn(decisionLabels, decision) ||
    !Array.isArray(body.ids) ||
    !body.ids.length ||
    body.ids.length > 10000 ||
    body.ids.some(
      (id) => typeof id !== "string" || !id.length || id.length > 512,
    )
  )
    throw new AppError(
      "invalid",
      "Choose valid entries and a review decision.",
    );
  const ids = [...new Set(body.ids as string[])];
  return db.transaction(async (tx) => {
    // Serializes reviews and snapshot publication for this user's playlist.
    const current = (
      await tx.query<{ active_import_id: string; review_revision: number }>(
        "SELECT active_import_id,review_revision FROM library_playlist WHERE user_id=$1 AND youtube_id=$2 FOR UPDATE",
        [userId, playlist],
      )
    ).rows[0];
    if (!current) throw new AppError("not_found", "Playlist not found.", 404);
    if (
      current.active_import_id !== snapshot ||
      current.review_revision !== revision
    )
      throw new AppError(
        "review_changed",
        "The playlist or its decisions changed. Reload the workspace and select entries again.",
        409,
      );
    const entries = (
      await tx.query<{ playlist_item_id: string; decision: Decision }>(
        `
      SELECT i.playlist_item_id,coalesce(d.decision,'unreviewed') AS decision FROM import_item i
      LEFT JOIN playlist_decision d ON d.user_id=$1 AND d.playlist_id=$2 AND d.playlist_item_id=i.playlist_item_id
      WHERE i.import_id=$3 AND i.playlist_item_id=ANY($4::text[])`,
        [userId, playlist, snapshot, ids],
      )
    ).rows;
    if (entries.length !== ids.length)
      throw new AppError(
        "review_changed",
        "Some selected entries are no longer in this snapshot. Reload the workspace.",
        409,
      );
    const protectedCount = entries.filter(
      (e) =>
        e.decision === "keep" &&
        decision !== "keep" &&
        decision !== "unreviewed",
    ).length;
    const eligible = entries
      .filter(
        (e) =>
          e.decision !== decision &&
          !(
            e.decision === "keep" &&
            decision !== "unreviewed" &&
            decision !== "keep"
          ),
      )
      .map((e) => e.playlist_item_id);
    if (eligible.length) {
      if (decision === "unreviewed")
        await tx.query(
          "DELETE FROM playlist_decision WHERE user_id=$1 AND playlist_id=$2 AND playlist_item_id=ANY($3::text[])",
          [userId, playlist, eligible],
        );
      else
        await tx.query(
          `INSERT INTO playlist_decision(user_id,playlist_id,playlist_item_id,decision)
        SELECT $1,$2,id,$4 FROM unnest($3::text[]) id
        ON CONFLICT(user_id,playlist_id,playlist_item_id) DO UPDATE SET decision=excluded.decision,updated_at=now()`,
          [userId, playlist, eligible, decision],
        );
      await tx.query(
        "UPDATE library_playlist SET review_revision=review_revision+1 WHERE user_id=$1 AND youtube_id=$2",
        [userId, playlist],
      );
    }
    return {
      changed: eligible.length,
      protected: protectedCount,
      revision: revision + (eligible.length ? 1 : 0),
    };
  });
}
