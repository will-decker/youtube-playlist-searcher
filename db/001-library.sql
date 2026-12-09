CREATE TABLE IF NOT EXISTS library_playlist (
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  youtube_id text NOT NULL,
  channel_id text NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  privacy text NOT NULL,
  source_item_count integer NOT NULL DEFAULT 0,
  active_import_id uuid,
  discovered_at timestamptz NOT NULL DEFAULT now(),
  synced_at timestamptz,
  PRIMARY KEY (user_id, youtube_id)
);

CREATE TABLE IF NOT EXISTS import_job (
  id uuid PRIMARY KEY,
  user_id text NOT NULL,
  playlist_id text NOT NULL,
  account_id text NOT NULL REFERENCES account(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','running','paused','complete','cancelled')),
  phase text NOT NULL DEFAULT 'import' CHECK (phase IN ('import','verify')),
  next_page_token text,
  token_history text[] NOT NULL DEFAULT '{}',
  expected_count integer NOT NULL,
  imported_count integer NOT NULL DEFAULT 0,
  verified_count integer NOT NULL DEFAULT 0,
  lease_token uuid,
  lease_until timestamptz,
  error_code text,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  FOREIGN KEY (user_id, playlist_id) REFERENCES library_playlist(user_id, youtube_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS import_job_one_active ON import_job(user_id, playlist_id)
  WHERE state IN ('queued','running','paused');
CREATE INDEX IF NOT EXISTS import_job_queue ON import_job(state, updated_at);
CREATE INDEX IF NOT EXISTS import_job_account ON import_job(account_id);

CREATE TABLE IF NOT EXISTS import_item (
  import_id uuid NOT NULL REFERENCES import_job(id) ON DELETE CASCADE,
  playlist_item_id text NOT NULL,
  video_id text,
  position integer NOT NULL,
  etag text NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  uploader text NOT NULL DEFAULT '',
  uploader_id text,
  published_at timestamptz,
  added_at timestamptz,
  duration text,
  thumbnail text,
  availability text NOT NULL CHECK (availability IN ('available','metadata_unavailable')),
  PRIMARY KEY (import_id, playlist_item_id)
);
CREATE INDEX IF NOT EXISTS import_item_order ON import_item(import_id, position, playlist_item_id);

CREATE TABLE IF NOT EXISTS api_budget (
  bucket text NOT NULL,
  day date NOT NULL DEFAULT CURRENT_DATE,
  calls integer NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, day)
);

-- These are server-owned tables in an unexposed schema. No browser database
-- credentials or direct Data API access are used, including on Supabase.
REVOKE ALL ON SCHEMA playlist_app FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA playlist_app FROM PUBLIC;

-- The server role owns these tables and enforces user isolation in queries.
-- RLS without browser policies also denies rows to any accidentally granted
-- non-owner role. Include Better Auth tables created before this migration.
DO $$
DECLARE app_table record;
BEGIN
  FOR app_table IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'playlist_app'
  LOOP
    EXECUTE format('ALTER TABLE playlist_app.%I ENABLE ROW LEVEL SECURITY', app_table.tablename);
  END LOOP;
END $$;
