-- Reviewed YouTube change plans (starting with bounded copy to a new playlist).
-- Plans are immutable once approved and track per-item outcomes, uncertain
-- timeouts, quota pauses, and destination verification in the private schema.
CREATE TABLE IF NOT EXISTS change_plan (
  id uuid PRIMARY KEY,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  source_playlist_id text NOT NULL,
  snapshot_id uuid NOT NULL REFERENCES import_job(id) ON DELETE CASCADE,
  account_id text NOT NULL REFERENCES account(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('copy_new_playlist')),
  state text NOT NULL DEFAULT 'draft' CHECK (
    state IN ('draft','queued','running','paused','verifying','complete','partial','cancelled')
  ),
  destination_title text NOT NULL,
  destination_description text NOT NULL DEFAULT '',
  destination_privacy text NOT NULL DEFAULT 'private' CHECK (destination_privacy IN ('private','unlisted','public')),
  destination_playlist_id text,
  destination_etag text,
  estimated_quota integer NOT NULL DEFAULT 0,
  quota_used integer NOT NULL DEFAULT 0,
  total_items integer NOT NULL DEFAULT 0,
  completed_items integer NOT NULL DEFAULT 0,
  failed_items integer NOT NULL DEFAULT 0,
  skipped_items integer NOT NULL DEFAULT 0,
  verified_items integer NOT NULL DEFAULT 0,
  verify_next_page_token text,
  lease_token uuid,
  lease_until timestamptz,
  error_code text,
  error_message text,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  FOREIGN KEY (user_id, source_playlist_id) REFERENCES library_playlist(user_id, youtube_id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS change_plan_one_active
  ON change_plan(user_id, source_playlist_id)
  WHERE state IN ('queued','running','paused','verifying');
CREATE INDEX IF NOT EXISTS change_plan_history
  ON change_plan(user_id, source_playlist_id, created_at DESC);
CREATE INDEX IF NOT EXISTS change_plan_queue
  ON change_plan(state, updated_at);
CREATE INDEX IF NOT EXISTS change_plan_account
  ON change_plan(account_id);

CREATE TABLE IF NOT EXISTS change_operation (
  plan_id uuid NOT NULL REFERENCES change_plan(id) ON DELETE CASCADE,
  seq integer NOT NULL,
  source_playlist_item_id text NOT NULL,
  video_id text NOT NULL,
  title text NOT NULL,
  position integer NOT NULL,
  source_decision text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending','uncertain','succeeded','failed','skipped')
  ),
  destination_playlist_item_id text,
  verified boolean NOT NULL DEFAULT false,
  attempts integer NOT NULL DEFAULT 0,
  error_code text,
  error_message text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, seq),
  UNIQUE (plan_id, source_playlist_item_id)
);

CREATE INDEX IF NOT EXISTS change_operation_status
  ON change_operation(plan_id, status, seq);

ALTER TABLE change_plan ENABLE ROW LEVEL SECURITY;
ALTER TABLE change_operation ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON change_plan, change_operation FROM PUBLIC;
