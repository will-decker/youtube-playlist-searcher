const { parsePlaylistId } = require('./playlistId');
const { getPlaylistMetadata } = require('./playlistMetadata');
const { parseIsoDuration } = require('./playlistStats');

const YOUTUBE_API_URL = 'https://www.googleapis.com/youtube/v3';
const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;
const DEFAULT_PLAYLIST_RATE_LIMIT_MAX = 60;
const DEFAULT_MAX_RATE_LIMIT_ENTRIES = 2000;

function firstValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

function getClientIp(req) {
  const vercelForwarded = req?.headers?.['x-vercel-forwarded-for'];
  if (typeof vercelForwarded === 'string' && vercelForwarded.trim()) {
    return vercelForwarded.split(',')[0].trim();
  }
  const realIp = req?.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  const forwarded = req?.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded[0]) {
    return String(forwarded[0]).split(',')[0].trim();
  }
  return req?.socket?.remoteAddress || 'unknown';
}

function createRateLimiter({
  windowMs = DEFAULT_RATE_LIMIT_WINDOW_MS,
  maxRequests = DEFAULT_PLAYLIST_RATE_LIMIT_MAX,
  maxEntries = DEFAULT_MAX_RATE_LIMIT_ENTRIES,
  now = () => Date.now(),
} = {}) {
  const buckets = new Map();

  return function check(req) {
    const currentTime = now();
    if (buckets.size >= maxEntries) {
      for (const [key, entry] of buckets.entries()) {
        if (entry.resetAt <= currentTime) {
          buckets.delete(key);
        }
      }
      if (buckets.size >= maxEntries) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) buckets.delete(oldestKey);
      }
    }

    const ip = getClientIp(req);
    const existing = buckets.get(ip);

    if (!existing || existing.resetAt <= currentTime) {
      buckets.set(ip, { count: 1, resetAt: currentTime + windowMs });
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - 1),
        retryAfterSeconds: Math.ceil(windowMs / 1000),
      };
    }

    if (existing.count >= maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - currentTime) / 1000)),
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - existing.count),
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - currentTime) / 1000)),
    };
  };
}

async function readJson(response) {
  try {
    return await response.json();
  } catch (error) {
    return null;
  }
}

function getYouTubeErrorMessage(errorData) {
  return errorData?.error?.message || 'YouTube returned an error while loading this playlist.';
}

async function enrichItemsWithDurations({ items, apiKey, fetchImpl }) {
  if (!Array.isArray(items) || items.length === 0) return items;

  const uniqueVideoIds = [];
  const seen = new Set();

  for (const item of items) {
    const videoId = getPlaylistMetadata(item).videoId;
    if (videoId && !seen.has(videoId)) {
      seen.add(videoId);
      uniqueVideoIds.push(videoId);
    }
  }

  if (uniqueVideoIds.length === 0) return items;

  const videosUrl = new URL(`${YOUTUBE_API_URL}/videos`);
  videosUrl.searchParams.set('part', 'contentDetails');
  videosUrl.searchParams.set('id', uniqueVideoIds.slice(0, 50).join(','));
  videosUrl.searchParams.set('key', apiKey);

  try {
    const response = await fetchImpl(videosUrl.toString());
    if (!response || !response.ok) return items;

    const data = await readJson(response);
    if (!data || !Array.isArray(data.items) || data.items.length === 0) return items;

    const durationsById = new Map();
    for (const video of data.items) {
      const isoDuration = video?.contentDetails?.duration;
      const parsedSeconds = parseIsoDuration(isoDuration);
      if (typeof video?.id === 'string' && parsedSeconds !== null) {
        durationsById.set(video.id, {
          isoDuration,
          durationSeconds: parsedSeconds,
        });
      }
    }

    if (durationsById.size === 0) return items;

    return items.map((item) => {
      const videoId = getPlaylistMetadata(item).videoId;
      const durationInfo = videoId ? durationsById.get(videoId) : null;
      if (!durationInfo) return item;

      return {
        ...item,
        contentDetails: {
          ...(item.contentDetails || {}),
          duration: durationInfo.isoDuration,
        },
        durationSeconds: durationInfo.durationSeconds,
      };
    });
  } catch (error) {
    return items;
  }
}

async function fetchPlaylistItems({ playlistId, pageToken, apiKey, fetchImpl, logger }) {
  const fetchUrl = new URL(`${YOUTUBE_API_URL}/playlistItems`);
  fetchUrl.searchParams.set('part', 'snippet,contentDetails,status');
  fetchUrl.searchParams.set('maxResults', '50');
  fetchUrl.searchParams.set('playlistId', playlistId);
  fetchUrl.searchParams.set('key', apiKey);

  const cleanPageToken = firstValue(pageToken);
  if (cleanPageToken) {
    fetchUrl.searchParams.set('pageToken', cleanPageToken);
  }

  let response;
  try {
    response = await fetchImpl(fetchUrl.toString());
  } catch (error) {
    return {
      status: 502,
      body: { error: 'Could not reach YouTube. Please try again in a moment.' },
    };
  }

  const data = await readJson(response);

  if (!response.ok) {
    logger.error('YouTube API Error:', JSON.stringify(data, null, 2));
    return {
      status: 502,
      body: { error: getYouTubeErrorMessage(data) },
    };
  }

  if (!data || !Array.isArray(data.items)) {
    logger.error('Unexpected YouTube API response:', JSON.stringify(data, null, 2));
    return {
      status: 502,
      body: { error: 'YouTube returned an unexpected response for this playlist.' },
    };
  }

  const enrichedItems = await enrichItemsWithDurations({
    items: data.items,
    apiKey,
    fetchImpl,
  });

  return {
    status: 200,
    body: enrichedItems === data.items ? data : { ...data, items: enrichedItems },
  };
}

function createPlaylistHandler({
  env = process.env,
  fetch = globalThis.fetch,
  logger = console,
  rateLimit = {},
} = {}) {
  const checkRateLimit =
    rateLimit === false
      ? null
      : createRateLimiter({
          windowMs: rateLimit.windowMs ?? DEFAULT_RATE_LIMIT_WINDOW_MS,
          maxRequests: rateLimit.maxRequests ?? DEFAULT_PLAYLIST_RATE_LIMIT_MAX,
          maxEntries: rateLimit.maxEntries ?? DEFAULT_MAX_RATE_LIMIT_ENTRIES,
          now: rateLimit.now,
        });

  return async function handler(req, res) {
    if (req.method !== 'GET') {
      res.setHeader?.('Allow', 'GET');
      return res.status(405).json({ error: 'Method not allowed.' });
    }

    if (checkRateLimit) {
      const limit = checkRateLimit(req);
      if (!limit.allowed) {
        res.setHeader?.('Retry-After', String(limit.retryAfterSeconds));
        return res.status(429).json({
          error: 'Too many playlist requests. Please wait a moment and try again.',
        });
      }
    }

    const parsedPlaylist = parsePlaylistId(req.query?.playlistId);
    if (parsedPlaylist.error) {
      return res.status(400).json({ error: parsedPlaylist.error });
    }

    if (!env.YOUTUBE_API_KEY) {
      return res.status(503).json({
        error: 'YOUTUBE_API_KEY is not configured. Add it to .env.local before searching playlists.',
      });
    }

    const result = await fetchPlaylistItems({
      playlistId: parsedPlaylist.playlistId,
      pageToken: req.query?.pageToken,
      apiKey: env.YOUTUBE_API_KEY,
      fetchImpl: fetch,
      logger,
    });

    return res.status(result.status).json(result.body);
  };
}

module.exports = {
  createPlaylistHandler,
  createRateLimiter,
  enrichItemsWithDurations,
  fetchPlaylistItems,
  getClientIp,
};
