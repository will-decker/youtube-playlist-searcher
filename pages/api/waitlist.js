import { database } from '../../server/db';
import { AppError } from '../../server/errors';
import { saveWaitlistSignup } from '../../server/waitlist';

const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 10;
const MAX_TRACKED_IPS = 2000;

const ipBuckets = new Map();

function getClientIp(req) {
  const vercelForwarded = req.headers?.['x-vercel-forwarded-for'];
  if (typeof vercelForwarded === 'string' && vercelForwarded.trim()) {
    return vercelForwarded.split(',')[0].trim();
  }
  const realIp = req.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded[0]) {
    return String(forwarded[0]).split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const current = ipBuckets.get(ip);

  if (!current || now >= current.resetAt) {
    if (ipBuckets.size >= MAX_TRACKED_IPS) {
      for (const [key, entry] of ipBuckets.entries()) {
        if (now >= entry.resetAt) ipBuckets.delete(key);
      }
      if (ipBuckets.size >= MAX_TRACKED_IPS) {
        const oldestKey = ipBuckets.keys().next().value;
        if (oldestKey !== undefined) ipBuckets.delete(oldestKey);
      }
    }
    ipBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (current.count >= RATE_LIMIT_MAX_REQUESTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }

  current.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

function parseBody(body) {
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    return body;
  }
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      return null;
    }
  }
  return null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({
      error: 'Method not allowed.',
      message: 'Method not allowed.',
      code: 'method_not_allowed',
    });
  }

  const rateLimit = checkRateLimit(getClientIp(req));
  if (!rateLimit.allowed) {
    res.setHeader('Retry-After', String(rateLimit.retryAfterSeconds));
    return res.status(429).json({
      error: 'Too many signup attempts. Please wait a few minutes and try again.',
      message: 'Too many signup attempts. Please wait a few minutes and try again.',
      code: 'rate_limited',
    });
  }

  const payload = parseBody(req.body);
  if (!payload) {
    return res.status(400).json({
      error: 'Request body must be a JSON object.',
      message: 'Request body must be a JSON object.',
      code: 'invalid_body',
    });
  }

  try {
    const result = await saveWaitlistSignup(database(), {
      email: payload.email,
      playlistSize: payload.playlistSize ?? payload.playlist_size,
      primaryGoal: payload.primaryGoal ?? payload.primary_goal,
      sourcePath: payload.sourcePath ?? payload.source_path ?? '/',
    });

    return res.status(result.alreadyRegistered ? 200 : 201).json({
      ok: true,
      alreadyRegistered: result.alreadyRegistered,
      message: result.alreadyRegistered
        ? 'This email is already on the early access list.'
        : 'You are on the early access list.',
      signup: {
        id: result.id,
        email: result.email,
        createdAt: result.createdAt,
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      return res.status(error.status).json({
        error: error.message,
        message: error.message,
        code: error.code,
      });
    }

    const code =
      error && typeof error === 'object' && 'code' in error
        ? String(error.code || '')
        : '';

    console.error(
      'Waitlist request failed',
      error instanceof Error ? error.name : 'UnknownError',
      code || undefined,
    );

    if (['XX000', 'ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', '42P01'].includes(code)) {
      return res.status(503).json({
        error: 'Early access signup is temporarily unavailable. Please try again shortly.',
        message: 'Early access signup is temporarily unavailable. Please try again shortly.',
        code: 'database_unavailable',
      });
    }

    return res.status(500).json({
      error: 'Unable to save your signup right now. Please try again.',
      message: 'Unable to save your signup right now. Please try again.',
      code: 'internal',
    });
  }
}
