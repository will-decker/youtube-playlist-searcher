import { getAuth, YOUTUBE_READ_SCOPE } from "./auth";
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
}

export async function googleAccount(db: Database, userId: string) {
  const { rows } = await db.query<{ id: string; scope: string }>(
    'SELECT id, scope FROM account WHERE "userId"=$1 AND "providerId"=$2 ORDER BY "createdAt" LIMIT 1',
    [userId, "google"],
  );
  if (!rows[0] || !rows[0].scope?.split(/[ ,]+/).includes(YOUTUBE_READ_SCOPE)) {
    throw new AppError(
      "reconnect",
      "Reconnect Google and allow read-only access to YouTube.",
      403,
    );
  }
  return rows[0];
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
