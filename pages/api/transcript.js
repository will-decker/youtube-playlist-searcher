import { resolveTranscript } from '../../lib/transcriptPipeline';
import { createRateLimiter } from '../../lib/playlistApi';

const checkRateLimit = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
});

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader?.('Allow', 'GET');
    return res.status(405).json({
      status: 'error',
      source: 'request',
      transcript: [],
      message: 'Method not allowed.',
    });
  }

  const limit = checkRateLimit(req);
  if (!limit.allowed) {
    res.setHeader?.('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({
      status: 'error',
      source: 'rate_limit',
      transcript: [],
      message: 'Too many transcript requests. Please wait a moment and try again.',
    });
  }

  const { videoId } = req.query || {};

  if (!videoId || typeof videoId !== 'string') {
    return res.status(400).json({
      status: 'error',
      source: 'request',
      transcript: [],
      message: 'A videoId query parameter is required.',
    });
  }

  try {
    const result = await resolveTranscript(videoId);
    const statusCode = result.status === 'error' ? 502 : 200;

    return res.status(statusCode).json(result);
  } catch (error) {
    console.warn('Transcript Fetch Error:', error.message);
    return res.status(500).json({
      status: 'error',
      source: 'server',
      transcript: [],
      message: 'Transcript lookup failed unexpectedly.',
    });
  }
}
