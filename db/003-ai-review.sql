CREATE TABLE IF NOT EXISTS ai_review_run (
  id uuid PRIMARY KEY,
  user_id text NOT NULL,
  playlist_id text NOT NULL,
  snapshot_id uuid NOT NULL REFERENCES import_job(id) ON DELETE CASCADE,
  purpose text NOT NULL,
  model text NOT NULL,
  rubric_version text NOT NULL,
  "references" jsonb NOT NULL,
  state text NOT NULL CHECK (state IN ('queued','running','paused','complete','cancelled')),
  lease_token uuid,
  lease_until timestamptz,
  error_message text,
  calls integer NOT NULL DEFAULT 0,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (user_id, playlist_id) REFERENCES library_playlist(user_id,youtube_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS ai_review_one_active ON ai_review_run(user_id,playlist_id)
  WHERE state IN ('queued','running','paused');
CREATE INDEX IF NOT EXISTS ai_review_history ON ai_review_run(user_id,playlist_id,created_at DESC);
CREATE INDEX IF NOT EXISTS ai_review_snapshot ON ai_review_run(snapshot_id);
CREATE TABLE IF NOT EXISTS ai_review_suggestion (
  run_id uuid NOT NULL REFERENCES ai_review_run(id) ON DELETE CASCADE,
  snapshot_id uuid NOT NULL,
  playlist_item_id text NOT NULL,
  base_decision text NOT NULL,
  base_updated_at timestamptz,
  status text NOT NULL CHECK (status IN ('pending','ready','approved','dismissed','skipped')),
  skip_reason text,
  assessment jsonb,
  reviewed_at timestamptz,
  PRIMARY KEY (run_id,playlist_item_id),
  FOREIGN KEY (snapshot_id,playlist_item_id) REFERENCES import_item(import_id,playlist_item_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ai_review_item_snapshot ON ai_review_suggestion(snapshot_id,playlist_item_id);
ALTER TABLE ai_review_run ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_review_suggestion ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ai_review_run,ai_review_suggestion FROM PUBLIC;
