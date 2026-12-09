const { parsePlaylistId } = require('./playlistId');

const YOUTUBE_API_URL = 'https://www.googleapis.com/youtube/v3';

function firstValue(value) {
  return Array.isArray(value) ? value[0] : value;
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

  return {
    status: 200,
    body: data,
  };
}

function createPlaylistHandler({
  env = process.env,
  fetch = globalThis.fetch,
  logger = console,
} = {}) {
  return async function handler(req, res) {
    if (req.method && req.method !== 'GET') {
      res.setHeader?.('Allow', 'GET');
      return res.status(405).json({ error: 'Method not allowed.' });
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
  fetchPlaylistItems,
};
