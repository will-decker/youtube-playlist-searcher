import { randomUUID } from "node:crypto";
import type { Database } from "./db";
import { AppError } from "./errors";
import {
  normalizeItem,
  type Resource,
  type YouTubeClient,
  type ImportedItem,
} from "./youtube";

export interface ImportJob {
  id: string;
  user_id: string;
  playlist_id: string;
  account_id: string;
  state: "queued" | "running" | "paused" | "complete" | "cancelled";
  phase: "import" | "verify";
  next_page_token: string | null;
  token_history: string[];
  expected_count: number;
  imported_count: number;
  verified_count: number;
  lease_token: string | null;
  error_code: string | null;
  error_message: string | null;
}

export async function savePlaylist(
  db: Database,
  userId: string,
  item: Resource,
) {
  if (
    !item.snippet?.channelId ||
    typeof item.contentDetails?.itemCount !== "number"
  )
    throw new AppError("upstream", "Playlist details were incomplete.", 502);
  await db.query(
    `INSERT INTO library_playlist(user_id,youtube_id,channel_id,title,description,privacy,source_item_count)
     VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(user_id,youtube_id) DO UPDATE SET
     channel_id=excluded.channel_id,title=excluded.title,description=excluded.description,
     privacy=excluded.privacy,source_item_count=excluded.source_item_count,discovered_at=now()`,
    [
      userId,
      item.id,
      item.snippet.channelId,
      item.snippet.title || "Untitled playlist",
      item.snippet.description || "",
      item.status?.privacyStatus || "unknown",
      item.contentDetails.itemCount,
    ],
  );
}

export async function startImport(
  db: Database,
  youtube: YouTubeClient,
  userId: string,
  accountId: string,
  playlistId: string,
) {
  const [playlists, channels] = await Promise.all([
    youtube.get("playlists", {
      part: "snippet,contentDetails,status",
      id: playlistId,
    }),
    youtube.get("channels", { part: "id", mine: "true", maxResults: "50" }),
  ]);
  const playlist = playlists.items.find((item) => item.id === playlistId);
  if (
    !playlist ||
    !channels.items.some(
      (channel) => channel.id === playlist.snippet?.channelId,
    )
  ) {
    throw new AppError(
      "not_owned",
      "Choose a regular playlist owned by the connected YouTube channel.",
      403,
    );
  }
  return db.transaction(async (tx) => {
    // Serializes starts for this user, including starts for different playlists.
    await tx.query('SELECT id FROM "user" WHERE id=$1 FOR UPDATE', [userId]);
    const existing = await tx.query<ImportJob>(
      `SELECT * FROM import_job WHERE user_id=$1 AND playlist_id=$2 AND state IN ('queued','running','paused')`,
      [userId, playlistId],
    );
    if (existing.rows[0]) return existing.rows[0];
    const active = await tx.query(
      `SELECT id FROM import_job WHERE user_id=$1 AND state IN ('queued','running')`,
      [userId],
    );
    if (active.rows.length >= 2)
      throw new AppError(
        "busy",
        "Finish or cancel an existing import before starting another.",
        409,
      );
    await savePlaylist(tx, userId, playlist);
    const result = await tx.query<ImportJob>(
      `INSERT INTO import_job(id,user_id,playlist_id,account_id,expected_count) VALUES($1,$2,$3,$4,$5) RETURNING *`,
      [
        randomUUID(),
        userId,
        playlistId,
        accountId,
        playlist.contentDetails!.itemCount,
      ],
    );
    return result.rows[0];
  });
}

async function insertItems(db: Database, jobId: string, items: ImportedItem[]) {
  await db.query(
    `INSERT INTO import_item(import_id,playlist_item_id,video_id,position,etag,title,description,uploader,uploader_id,published_at,added_at,duration,thumbnail,availability)
    SELECT $1,r.* FROM jsonb_to_recordset($2::jsonb) AS r(playlist_item_id text,video_id text,position integer,etag text,title text,description text,uploader text,uploader_id text,published_at timestamptz,added_at timestamptz,duration text,thumbnail text,availability text)
    ON CONFLICT(import_id,playlist_item_id) DO UPDATE SET position=excluded.position,etag=excluded.etag,title=excluded.title,description=excluded.description,uploader=excluded.uploader,uploader_id=excluded.uploader_id,published_at=excluded.published_at,added_at=excluded.added_at,duration=excluded.duration,thumbnail=excluded.thumbnail,availability=excluded.availability,video_id=excluded.video_id`,
    [jobId, JSON.stringify(items)],
  );
}

const changed = () =>
  new AppError(
    "source_changed",
    "The playlist changed during import. Restart to capture its current contents.",
    409,
  );

export async function runImportStep(
  db: Database,
  jobId: string,
  userId: string,
  makeClient: (job: ImportJob) => YouTubeClient,
) {
  const lease = randomUUID();
  const claim = await db.query<ImportJob>(
    `UPDATE import_job SET state='running',lease_token=$3,lease_until=now()+interval '90 seconds',updated_at=now()
     WHERE id=$1 AND user_id=$2 AND state IN ('queued','running')
     AND (lease_until IS NULL OR lease_until<now()) RETURNING *`,
    [jobId, userId, lease],
  );
  const job = claim.rows[0];
  if (!job) return;
  try {
    const youtube = makeClient(job);
    const params: Record<string, string> = {
      part: "snippet,contentDetails,status",
      playlistId: job.playlist_id,
      maxResults: "50",
    };
    if (job.next_page_token) params.pageToken = job.next_page_token;
    const page = await youtube.get("playlistItems", params);
    const next = page.nextPageToken || null;
    if (
      page.items.length > 50 ||
      (next &&
        (!page.items.length ||
          next === job.next_page_token ||
          job.token_history.includes(next)))
    )
      throw changed();
    if (
      typeof page.pageInfo?.totalResults === "number" &&
      page.pageInfo.totalResults !== job.expected_count
    )
      throw changed();
    let items: ImportedItem[] = [];
    if (job.phase === "import") {
      const ids = [
        ...new Set(
          page.items
            .map(
              (item) =>
                item.contentDetails?.videoId ||
                item.snippet?.resourceId?.videoId,
            )
            .filter((id): id is string => !!id),
        ),
      ];
      const videos = ids.length
        ? await youtube.get("videos", {
            part: "snippet,contentDetails,status",
            id: ids.join(","),
          })
        : { items: [] };
      const byId = new Map(videos.items.map((video) => [video.id, video]));
      items = page.items.map((item) =>
        normalizeItem(
          item,
          byId.get(
            item.contentDetails?.videoId ||
              item.snippet?.resourceId?.videoId ||
              "",
          ),
        ),
      );
    }
    await db.transaction(async (tx) => {
      const current = await tx.query<ImportJob>(
        `SELECT * FROM import_job WHERE id=$1 AND user_id=$2 FOR UPDATE`,
        [job.id, userId],
      );
      if (
        current.rows[0]?.lease_token !== lease ||
        current.rows[0]?.state !== "running"
      )
        return;
      let count = job.imported_count;
      let verified = job.verified_count;
      if (job.phase === "import") {
        await insertItems(tx, job.id, items);
        const result = await tx.query<{ count: number }>(
          "SELECT count(*)::int AS count FROM import_item WHERE import_id=$1",
          [job.id],
        );
        count = result.rows[0].count;
        if (
          count !== job.imported_count + items.length ||
          count > job.expected_count ||
          (!next && count !== job.expected_count)
        )
          throw changed();
      } else {
        const saved = await tx.query<{
          playlist_item_id: string;
          position: number;
          etag: string;
        }>(
          "SELECT playlist_item_id,position,etag FROM import_item WHERE import_id=$1 AND playlist_item_id=ANY($2::text[])",
          [job.id, page.items.map((item) => item.id)],
        );
        const byId = new Map(
          saved.rows.map((item) => [item.playlist_item_id, item]),
        );
        if (
          new Set(page.items.map((item) => item.id)).size !==
            page.items.length ||
          page.items.some((item, index) => {
            const stored = byId.get(item.id);
            return (
              !stored ||
              stored.etag !== item.etag ||
              stored.position !== item.snippet?.position ||
              stored.position !== job.verified_count + index
            );
          })
        )
          throw changed();
        verified += page.items.length;
        if (
          verified > job.expected_count ||
          (!next && verified !== job.expected_count)
        )
          throw changed();
      }
      const complete = job.phase === "verify" && !next;
      const phase = next ? job.phase : "verify";
      const history = next ? [...job.token_history, next] : [];
      await tx.query(
        `UPDATE import_job SET state=$2,phase=$3,next_page_token=$4,token_history=$5,imported_count=$6,verified_count=$7,
        lease_token=NULL,lease_until=NULL,error_code=NULL,error_message=NULL,updated_at=now(),completed_at=CASE WHEN $2='complete' THEN now() ELSE NULL END WHERE id=$1`,
        [
          job.id,
          complete ? "complete" : "queued",
          phase,
          next,
          history,
          count,
          verified,
        ],
      );
      if (complete) {
        await tx.query(
          "UPDATE library_playlist SET active_import_id=$3,synced_at=now() WHERE user_id=$1 AND youtube_id=$2",
          [userId, job.playlist_id, job.id],
        );
      }
    });
  } catch (error) {
    const safe =
      error instanceof AppError
        ? error
        : new AppError(
            "interrupted",
            "The import was interrupted. Progress is saved; resume to try again.",
            502,
          );
    await db.query(
      `UPDATE import_job SET state='paused',error_code=$3,error_message=$4,lease_token=NULL,lease_until=NULL,updated_at=now()
      WHERE id=$1 AND user_id=$2 AND lease_token=$5 AND state='running'`,
      [job.id, userId, safe.code, safe.message, lease],
    );
  }
}

export async function changeImport(
  db: Database,
  userId: string,
  id: string,
  action: "resume" | "cancel",
) {
  await db.transaction(async (tx) => {
    // Use the same user lock as startImport so resuming cannot bypass the limit.
    await tx.query('SELECT id FROM "user" WHERE id=$1 FOR UPDATE', [userId]);
    const result = await tx.query<ImportJob>(
      "SELECT * FROM import_job WHERE id=$1 AND user_id=$2 FOR UPDATE",
      [id, userId],
    );
    const job = result.rows[0];
    if (!job) throw new AppError("not_found", "Import not found.", 404);
    if (action === "resume" && job.error_code === "source_changed")
      throw changed();
    if (action === "resume" && job.state === "paused") {
      const active = await tx.query(
        "SELECT id FROM import_job WHERE user_id=$1 AND state IN ('queued','running')",
        [userId],
      );
      if (active.rows.length >= 2)
        throw new AppError(
          "busy",
          "Finish or cancel an existing import before resuming another.",
          409,
        );
    }
    await tx.query(
      `UPDATE import_job SET state=$3,lease_token=NULL,lease_until=NULL,error_code=NULL,error_message=NULL,updated_at=now()
       WHERE id=$1 AND user_id=$2 AND state=ANY($4::text[])`,
      [
        id,
        userId,
        action === "resume" ? "queued" : "cancelled",
        action === "resume" ? ["paused"] : ["queued", "running", "paused"],
      ],
    );
  });
}

export async function cleanupStoredData(db: Database) {
  await db.transaction(async (tx) => {
    // Expire cached YouTube snapshots older than 30 days (cascades import_item
    // and ai_review_*). Run the worker daily even when no imports are queued.
    await tx.query(
      "UPDATE library_playlist SET active_import_id=NULL,synced_at=NULL WHERE active_import_id IN (SELECT id FROM import_job WHERE created_at<now()-interval '30 days')",
    );
    await tx.query(
      "DELETE FROM import_job WHERE created_at<now()-interval '30 days'",
    );
    // Remove untouched stale playlists completely.
    await tx.query(
      `DELETE FROM library_playlist p
       WHERE greatest(p.discovered_at,coalesce(p.synced_at,p.discovered_at))<now()-interval '30 days'
         AND p.review_purpose IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM playlist_decision d
           WHERE d.user_id=p.user_id AND d.playlist_id=p.youtube_id
         )`,
    );
    // Scrub cached YouTube API metadata on stale playlists that hold user-authored
    // decisions or saved criteria so a 30-day hiatus never wipes the user's work.
    await tx.query(
      `UPDATE library_playlist
       SET channel_id='',title='Saved review — refresh playlists to restore',description='',
           privacy='unknown',source_item_count=0,active_import_id=NULL,synced_at=NULL,
           criteria_scan_token=NULL,criteria_scan_until=NULL
       WHERE greatest(discovered_at,coalesce(synced_at,discovered_at))<now()-interval '30 days'
         AND channel_id<>''`,
    );
    await tx.query("DELETE FROM api_budget WHERE day<CURRENT_DATE-2");
  });
}
