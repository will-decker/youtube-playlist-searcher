import type { Database } from "./db";
import { AppError } from "./errors";
import {
  defaultFilters,
  sortOptions,
  decisionLabels,
  type ReviewFilters,
  type ReviewResults,
} from "../lib/library-review";

export async function libraryState(db: Database, userId: string) {
  const [playlists, jobs] = await Promise.all([
    db.query(
      `SELECT p.*,coalesce(j.imported_count,0) AS saved_count,
        (SELECT count(*)::int FROM playlist_decision d WHERE d.user_id=p.user_id AND d.playlist_id=p.youtube_id) AS saved_decision_count,
        (p.channel_id='') AS metadata_expired
      FROM library_playlist p
      LEFT JOIN import_job j ON j.id=p.active_import_id WHERE p.user_id=$1 ORDER BY lower(p.title),p.youtube_id`,
      [userId],
    ),
    db.query(
      `SELECT DISTINCT ON (playlist_id) id,playlist_id,state,phase,expected_count,imported_count,verified_count,error_code,error_message
      FROM import_job WHERE user_id=$1 ORDER BY playlist_id,created_at DESC`,
      [userId],
    ),
  ]);
  return { playlists: playlists.rows, jobs: jobs.rows };
}

export function parseReviewFilters(
  input: Record<string, unknown>,
): ReviewFilters {
  const filters = { ...defaultFilters };
  const choices = {
    sort: Object.keys(sortOptions),
    availability: ["all", "available", "unavailable"],
    decision: ["all", ...Object.keys(decisionLabels)],
    duplicates: ["all", "duplicates"],
    duration: ["all", "short", "medium", "long", "unknown"],
    dateField: ["published", "added"],
  };
  for (const [key, values] of Object.entries(choices)) {
    const value = input[key];
    if (value === undefined) continue;
    if (typeof value !== "string" || !values.includes(value))
      throw new AppError("invalid", "Invalid review filter.");
    Object.assign(filters, { [key]: value });
  }
  for (const key of ["creator", "from", "to"] as const) {
    if (input[key] === undefined) continue;
    if (typeof input[key] !== "string" || input[key].length > 200)
      throw new AppError("invalid", "Invalid review filter.");
    filters[key] = input[key];
  }
  for (const value of [filters.from, filters.to])
    if (
      value &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        value.startsWith("0000-") ||
        !Number.isFinite(Date.parse(value)) ||
        new Date(value).toISOString().slice(0, 10) !== value)
    )
      throw new AppError("invalid", "Choose a valid date range.");
  if (filters.from && filters.to && filters.from > filters.to)
    throw new AppError(
      "invalid",
      "The start date must be before the end date.",
    );
  return filters;
}

const orders: Record<ReviewFilters["sort"], string> = {
  position: "position ASC",
  title: "lower(title) ASC",
  uploader: "nullif(lower(uploader),'') ASC NULLS LAST",
  published_desc: "published_at DESC NULLS LAST",
  published_asc: "published_at ASC NULLS LAST",
  added_desc: "added_at DESC NULLS LAST",
  added_asc: "added_at ASC NULLS LAST",
  duration_asc: "duration_seconds ASC NULLS LAST",
  duration_desc: "duration_seconds DESC NULLS LAST",
};
const escapePattern = (value: string) =>
  `%${value.replace(/[\\%_]/g, "\\$&")}%`;

export async function libraryItems(
  db: Database,
  userId: string,
  playlistId: string,
  query: string,
  page: number,
  snapshot?: string,
  input: Record<string, unknown> = {},
  selection = false,
): Promise<ReviewResults> {
  const filters = parseReviewFilters(input);
  const conditions = [
    "(title ILIKE $3 OR uploader ILIKE $3 OR description ILIKE $3)",
    "uploader ILIKE $4",
  ];
  if (filters.availability !== "all")
    conditions.push(
      filters.availability === "available"
        ? "availability='available'"
        : "availability<>'available'",
    );
  if (filters.decision !== "all")
    conditions.push(`decision='${filters.decision}'`);
  if (filters.duplicates === "duplicates") conditions.push("duplicate_count>1");
  const durations = {
    short: "duration_seconds<240",
    medium: "duration_seconds>=240 AND duration_seconds<=1200",
    long: "duration_seconds>1200",
    unknown: "duration_seconds IS NULL",
  };
  if (filters.duration !== "all") conditions.push(durations[filters.duration]);
  const dateColumn =
    filters.dateField === "published" ? "published_at" : "added_at";
  conditions.push(
    `($5::date IS NULL OR ${dateColumn}>=$5::date AT TIME ZONE 'UTC')`,
    `($6::date IS NULL OR ${dateColumn}<($6::date+1) AT TIME ZONE 'UTC')`,
  );
  const order = `${orders[filters.sort]}, position ASC, playlist_item_id ASC`;
  // One statement gives rows, counts, decisions and revision the same database
  // snapshot, including when another tab saves decisions concurrently.
  const result = await db.query<{ payload: ReviewResults }>(
    `
    WITH source AS (
      SELECT * FROM library_playlist WHERE user_id=$1 AND youtube_id=$2
    ), enriched AS (
      SELECT i.*,coalesce(d.decision,'unreviewed') AS decision,
        CASE WHEN i.video_id IS NULL THEN 0 ELSE count(*) OVER(PARTITION BY i.video_id)::int END AS duplicate_count
      FROM source p JOIN import_item i ON i.import_id=p.active_import_id
      LEFT JOIN playlist_decision d ON d.user_id=p.user_id AND d.playlist_id=p.youtube_id AND d.playlist_item_id=i.playlist_item_id
    ), filtered AS (SELECT * FROM enriched WHERE ${conditions.join(" AND ")}),
    visible AS (SELECT * FROM filtered ORDER BY ${order} LIMIT 50 OFFSET $7),
    summary AS (SELECT count(*)::int AS total,
      count(*) FILTER(WHERE decision='unreviewed')::int AS unreviewed,
      count(*) FILTER(WHERE decision='keep')::int AS keep,
      count(*) FILTER(WHERE decision='later')::int AS later,
      count(*) FILTER(WHERE decision='remove')::int AS remove,
      count(*) FILTER(WHERE availability<>'available')::int AS unavailable,
      count(*) FILTER(WHERE duplicate_count>1)::int AS duplicates FROM enriched)
    SELECT jsonb_build_object(
      'items', ${selection ? "'[]'::jsonb" : "coalesce((SELECT jsonb_agg(to_jsonb(v) ORDER BY " + order + ") FROM visible v),'[]'::jsonb)"},
      'total',(SELECT count(*)::int FROM filtered),'page',$8::int,'pageSize',50,
      'snapshot',p.active_import_id,'revision',p.review_revision,
      'summary',(SELECT to_jsonb(summary) FROM summary)
      ${selection ? ",'selectionIds',coalesce((SELECT jsonb_agg(playlist_item_id) FROM (SELECT playlist_item_id FROM filtered LIMIT 10001) ids),'[]'::jsonb)" : ""}
    ) AS payload FROM source p`,
    [
      userId,
      playlistId,
      escapePattern(query),
      escapePattern(filters.creator),
      filters.from || null,
      filters.to || null,
      (page - 1) * 50,
      page,
    ],
  );
  const data = result.rows[0]?.payload;
  if (!data) throw new AppError("not_found", "Playlist not found.", 404);
  if (snapshot && snapshot !== data.snapshot)
    throw new AppError(
      "snapshot_changed",
      "This playlist has a newer import. Reload the workspace before continuing.",
      409,
    );
  if (selection && data.total > 10000)
    throw new AppError(
      "invalid",
      "Narrow the filters to select at most 10,000 entries.",
    );
  return data;
}
