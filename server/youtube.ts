import { getAuth, YOUTUBE_READ_SCOPE, YOUTUBE_WRITE_SCOPE } from "./auth";
import type { Database } from "./db";
import { AppError } from "./errors";

export interface Resource {
  id: string;
  etag?: string;
  snippet?: {
    title?: string;
    description?: string;
    channelId?: string;
    channelTitle?: string;
    videoOwnerChannelTitle?: string;
    videoOwnerChannelId?: string;
    publishedAt?: string;
    position?: number;
    resourceId?: { videoId?: string };
    thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
  };
  contentDetails?: {
    videoId?: string;
    videoPublishedAt?: string;
    itemCount?: number;
    duration?: string;
  };
  status?: { privacyStatus?: string };
}

export interface YouTubePage {
  items: Resource[];
  nextPageToken?: string;
  pageInfo?: { totalResults?: number };
}
export interface YouTubeClient {
  get(resource: string, params: Record<string, string>): Promise<YouTubePage>;
  post?(
    resource: "playlists" | "playlistItems",
    params: Record<string, string>,
    body: Record<string, unknown>,
    quotaCost: number,
  ): Promise<Resource>;
}

export function scopeList(scope?: string | null) {
  return (scope || "").split(/[ ,]+/).filter(Boolean);
}

export function hasWriteScope(scope?: string | null) {
  return scopeList(scope).includes(YOUTUBE_WRITE_SCOPE);
}

export async function userWriteScope(db: Database, userId: string) {
  const { rows } = await db.query<{ scope: string | null }>(
    'SELECT scope FROM account WHERE "userId"=$1 AND "providerId"=$2 ORDER BY "createdAt" LIMIT 1',
    [userId, "google"],
  );
  return hasWriteScope(rows[0]?.scope);
}

export async function googleAccount(db: Database, userId: string) {
  const { rows } = await db.query<{ id: string; scope: string }>(
    'SELECT id, scope FROM account WHERE "userId"=$1 AND "providerId"=$2 ORDER BY "createdAt" LIMIT 1',
    [userId, "google"],
  );
  const scopes = scopeList(rows[0]?.scope);
  if (
    !rows[0] ||
    (!scopes.includes(YOUTUBE_READ_SCOPE) &&
      !scopes.includes(YOUTUBE_WRITE_SCOPE))
  ) {
    throw new AppError(
      "reconnect",
      "Reconnect Google and allow read-only access to YouTube.",
      403,
    );
  }
  return rows[0];
}

export async function googleWriteAccount(db: Database, userId: string) {
  const account = await googleAccount(db, userId);
  if (!hasWriteScope(account.scope)) {
    throw new AppError(
      "write_scope",
      "Authorize YouTube playlist editing for your connected Google account before applying a change plan.",
      403,
    );
  }
  return account;
}

export function writeQuotaLimit() {
  const configured = Number(
    process.env.YOUTUBE_DAILY_WRITE_QUOTA_BUDGET || 8000,
  );
  return Number.isSafeInteger(configured) &&
    configured >= 100 &&
    configured <= 500_000
    ? configured
    : 8000;
}

export async function writeQuotaStatus(db: Database, userId: string) {
  const limit = writeQuotaLimit();
  const { rows } = await db.query<{ bucket: string; calls: number }>(
    "SELECT bucket, calls FROM api_budget WHERE day=(now() AT TIME ZONE 'UTC')::date AND bucket=ANY($1::text[])",
    [["yt_write:project", `yt_write:user:${userId}`]],
  );
  const projectUsed =
    rows.find((r) => r.bucket === "yt_write:project")?.calls || 0;
  const userUsed =
    rows.find((r) => r.bucket === `yt_write:user:${userId}`)?.calls || 0;
  return {
    limit,
    projectUsed,
    userUsed,
    remaining: Math.max(0, limit - Math.max(projectUsed, userUsed)),
  };
}

export async function reserveWriteQuota(
  db: Database,
  userId: string,
  units: number,
) {
  const limit = writeQuotaLimit();
  await db.transaction(async (tx) => {
    for (const bucket of ["yt_write:project", `yt_write:user:${userId}`]) {
      await tx.query(
        "INSERT INTO api_budget(bucket,day,calls) VALUES($1,(now() AT TIME ZONE 'UTC')::date,0) ON CONFLICT DO NOTHING",
        [bucket],
      );
      const { rows } = await tx.query(
        `UPDATE api_budget SET calls=calls+$2
         WHERE bucket=$1 AND day=(now() AT TIME ZONE 'UTC')::date AND calls+$2<=$3
         RETURNING calls`,
        [bucket, units, limit],
      );
      if (!rows.length) {
        throw new AppError(
          "quota",
          "Today’s YouTube write quota budget has been reached. Progress is saved; resume tomorrow without duplicating copied videos.",
          429,
        );
      }
    }
  });
}

async function reserveRead(db: Database, userId: string) {
  await db.transaction(async (tx) => {
    for (const [bucket, limit] of [
      ["project", Number(process.env.YOUTUBE_DAILY_READ_BUDGET || 5000)],
      [`user:${userId}`, 1000],
    ] as const) {
      const { rows } = await tx.query(
        `INSERT INTO api_budget(bucket,calls) VALUES($1,1)
         ON CONFLICT(bucket,day) DO UPDATE SET calls=api_budget.calls+1
         WHERE api_budget.calls<$2 RETURNING calls`,
        [bucket, limit],
      );
      if (!rows.length)
        throw new AppError(
          "budget",
          "The daily import budget has been reached. Resume tomorrow.",
          429,
        );
    }
  });
}

export function youtubeClient(
  db: Database,
  userId: string,
  accountId: string,
): YouTubeClient {
  return {
    async get(resource, params) {
      const account = await googleAccount(db, userId);
      if (account.id !== accountId)
        throw new AppError(
          "reconnect",
          "Reconnect the Google account used for this import.",
          403,
        );
      let token: string;
      try {
        const credentials = await getAuth().api.getAccessToken({
          body: { accountId, userId },
        });
        if (!credentials.accessToken) throw new Error("Missing access token");
        token = credentials.accessToken;
      } catch {
        throw new AppError(
          "reconnect",
          "Google access could not be renewed. Reconnect, then resume the import.",
          401,
        );
      }
      await reserveRead(db, userId);
      const url = new URL(`https://www.googleapis.com/youtube/v3/${resource}`);
      Object.entries(params).forEach(([key, value]) =>
        url.searchParams.set(key, value),
      );
      let response: Response;
      try {
        response = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(15_000),
          cache: "no-store",
        });
      } catch {
        throw new AppError(
          "upstream",
          "YouTube did not respond. Your progress is saved; resume to try again.",
          502,
        );
      }
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const reason = data?.error?.errors?.[0]?.reason;
        if (response.status === 401)
          throw new AppError(
            "reconnect",
            "Google access expired. Reconnect, then resume.",
            401,
          );
        if (reason === "quotaExceeded" || response.status === 429)
          throw new AppError(
            "quota",
            "YouTube quota is temporarily exhausted. Resume later.",
            429,
          );
        if (reason === "invalidPageToken")
          throw new AppError(
            "source_changed",
            "The saved page token is no longer valid. Restart this import.",
            409,
          );
        if (response.status === 403 || response.status === 404)
          throw new AppError(
            "forbidden",
            "This account cannot access the requested playlist. Check the account and permissions.",
            403,
          );
        throw new AppError(
          "upstream",
          "YouTube could not complete the request. Resume to try again.",
          502,
        );
      }
      if (
        !data ||
        !Array.isArray(data.items) ||
        data.items.some(
          (item: Resource) => !item || typeof item.id !== "string",
        ) ||
        (data.nextPageToken !== undefined &&
          typeof data.nextPageToken !== "string")
      ) {
        throw new AppError(
          "upstream",
          "YouTube returned an incomplete response. Resume to try again.",
          502,
        );
      }
      return data as YouTubePage;
    },
    async post(resource, params, body, quotaCost) {
      const account = await googleWriteAccount(db, userId);
      if (account.id !== accountId)
        throw new AppError(
          "reconnect",
          "Reconnect the Google account used for this change plan.",
          403,
        );
      let token: string;
      try {
        const credentials = await getAuth().api.getAccessToken({
          body: { accountId, userId },
        });
        if (!credentials.accessToken) throw new Error("Missing access token");
        token = credentials.accessToken;
      } catch {
        throw new AppError(
          "reconnect",
          "Google access could not be renewed. Reconnect, then resume the plan.",
          401,
        );
      }
      await reserveWriteQuota(db, userId, quotaCost);
      const url = new URL(`https://www.googleapis.com/youtube/v3/${resource}`);
      Object.entries(params).forEach(([key, value]) =>
        url.searchParams.set(key, value),
      );
      let response: Response;
      try {
        response = await fetch(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(20_000),
          cache: "no-store",
        });
      } catch {
        throw new AppError(
          "uncertain",
          "YouTube did not reply before timeout. Reconcile before retrying so no duplicate entry is added.",
          504,
        );
      }
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const reason = data?.error?.errors?.[0]?.reason as string | undefined;
        if (response.status === 401)
          throw new AppError(
            "reconnect",
            "Google access expired. Reconnect, then resume.",
            401,
          );
        if (
          reason === "quotaExceeded" ||
          reason === "dailyLimitExceeded" ||
          response.status === 429
        )
          throw new AppError(
            "quota",
            "YouTube daily quota is exhausted. Progress is saved; resume after quota resets.",
            429,
          );
        if (
          reason === "insufficientPermissions" ||
          reason === "forbidden" ||
          (response.status === 403 && reason !== "videoNotFound")
        )
          throw new AppError(
            "write_scope",
            "This Google connection does not have permission to write to this playlist. Authorize YouTube playlist access and resume.",
            403,
          );
        if (
          resource === "playlistItems" &&
          (response.status === 404 ||
            response.status === 400 ||
            reason === "videoNotFound" ||
            reason === "playlistContainsMaximumNumberOfVideos")
        )
          throw new AppError(
            "item_failed",
            reason === "videoNotFound" || response.status === 404
              ? "Video is unavailable or private on YouTube and could not be copied."
              : "YouTube rejected this video entry.",
            422,
          );
        if (response.status >= 500)
          throw new AppError(
            "uncertain",
            "YouTube returned a temporary server error. Resume to reconcile and continue safely.",
            502,
          );
        throw new AppError(
          "upstream",
          "YouTube could not complete this write operation. Resume to try again.",
          502,
        );
      }
      if (!data || typeof data.id !== "string") {
        throw new AppError(
          "uncertain",
          "YouTube returned an incomplete write response. Resume to reconcile before retrying.",
          502,
        );
      }
      return data as Resource;
    },
  };
}

function date(value?: string) {
  return value && Number.isFinite(Date.parse(value))
    ? new Date(value).toISOString()
    : null;
}

export function normalizeItem(item: Resource, video?: Resource) {
  if (!item.id || !Number.isInteger(item.snippet?.position) || !item.etag)
    throw new AppError(
      "upstream",
      "Playlist membership data is incomplete.",
      502,
    );
  const snippet = item.snippet!;
  return {
    playlist_item_id: item.id,
    video_id:
      item.contentDetails?.videoId || snippet.resourceId?.videoId || null,
    position: snippet.position!,
    etag: item.etag,
    title: video?.snippet?.title || snippet.title || "Unavailable video",
    description: video?.snippet?.description || snippet.description || "",
    uploader:
      video?.snippet?.channelTitle || snippet.videoOwnerChannelTitle || "",
    uploader_id:
      video?.snippet?.channelId || snippet.videoOwnerChannelId || null,
    published_at: date(
      video?.snippet?.publishedAt || item.contentDetails?.videoPublishedAt,
    ),
    added_at: date(snippet.publishedAt),
    duration: video?.contentDetails?.duration || null,
    thumbnail:
      video?.snippet?.thumbnails?.medium?.url ||
      snippet.thumbnails?.medium?.url ||
      null,
    availability: video ? "available" : "metadata_unavailable",
  };
}
export type ImportedItem = ReturnType<typeof normalizeItem>;
