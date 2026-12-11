import { randomUUID } from "node:crypto";
import type { Database } from "./db";
import { AppError } from "./errors";

export interface WaitlistSignupInput {
  email: unknown;
  playlistSize?: unknown;
  playlist_size?: unknown;
  primaryGoal?: unknown;
  primary_goal?: unknown;
  sourcePath?: unknown;
  source_path?: unknown;
}

export interface WaitlistSignupRecord {
  id: string;
  email: string;
  playlistSize: string | null;
  primaryGoal: string | null;
  sourcePath: string | null;
  createdAt: string;
  alreadyRegistered: boolean;
}

interface WaitlistRow {
  id: string;
  email: string;
  playlist_size: string | null;
  primary_goal: string | null;
  source_path: string | null;
  created_at: Date | string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeWaitlistEmail(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new AppError("invalid_email", "Please enter a valid email address.", 400);
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized.length < 3 || normalized.length > 254) {
    throw new AppError("invalid_email", "Please enter a valid email address.", 400);
  }
  const atIndex = normalized.indexOf("@");
  if (
    atIndex <= 0 ||
    atIndex > 64 ||
    normalized.includes("..") ||
    !EMAIL_PATTERN.test(normalized)
  ) {
    throw new AppError("invalid_email", "Please enter a valid email address.", 400);
  }
  return normalized;
}

function normalizeOptionalText(raw: unknown, maxLength: number): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLength);
}

function mapRow(row: WaitlistRow, alreadyRegistered: boolean): WaitlistSignupRecord {
  const createdAt =
    row.created_at instanceof Date
      ? row.created_at.toISOString()
      : new Date(row.created_at).toISOString();

  return {
    id: row.id,
    email: row.email,
    playlistSize: row.playlist_size,
    primaryGoal: row.primary_goal,
    sourcePath: row.source_path,
    createdAt,
    alreadyRegistered,
  };
}

export async function saveWaitlistSignup(
  db: Database,
  input: WaitlistSignupInput,
): Promise<WaitlistSignupRecord> {
  const email = normalizeWaitlistEmail(input.email);
  const playlistSize = normalizeOptionalText(
    input.playlistSize ?? input.playlist_size,
    64,
  );
  const primaryGoal = normalizeOptionalText(
    input.primaryGoal ?? input.primary_goal,
    120,
  );
  const sourcePath = normalizeOptionalText(
    input.sourcePath ?? input.source_path,
    200,
  );

  const inserted = await db.query<WaitlistRow>(
    `INSERT INTO waitlist_signup (id, email, playlist_size, primary_goal, source_path)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (email) DO NOTHING
     RETURNING id, email, playlist_size, primary_goal, source_path, created_at`,
    [randomUUID(), email, playlistSize, primaryGoal, sourcePath],
  );

  if (inserted.rows[0]) {
    return mapRow(inserted.rows[0], false);
  }

  const existing = await db.query<WaitlistRow>(
    `SELECT id, email, playlist_size, primary_goal, source_path, created_at
     FROM waitlist_signup
     WHERE email = $1`,
    [email],
  );

  if (!existing.rows[0]) {
    throw new AppError(
      "waitlist_unavailable",
      "Could not save your waitlist signup. Please try again.",
      500,
    );
  }

  return mapRow(existing.rows[0], true);
}
