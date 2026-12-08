-- User decisions outlive individual snapshots, but are removed with the
-- playlist/account. Never attach them to video IDs: duplicates are independent.
ALTER TABLE library_playlist ADD COLUMN IF NOT EXISTS review_revision integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS playlist_decision (
  user_id text NOT NULL,
  playlist_id text NOT NULL,
  playlist_item_id text NOT NULL,
  decision text NOT NULL CHECK (decision IN ('keep', 'later', 'remove')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, playlist_id, playlist_item_id),
  FOREIGN KEY (user_id, playlist_id) REFERENCES library_playlist(user_id, youtube_id) ON DELETE CASCADE
);
ALTER TABLE playlist_decision ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON playlist_decision FROM PUBLIC;

-- YouTube durations are ISO 8601 day/time values. Unknown/malformed durations
-- stay unknown, and a stored numeric value makes sorting existing imports work.
CREATE OR REPLACE FUNCTION playlist_duration_seconds(value text)
RETURNS double precision LANGUAGE plpgsql IMMUTABLE STRICT
SET search_path = pg_catalog AS $$
BEGIN
  IF value !~ '^P([0-9]+D)?(T([0-9]+H)?([0-9]+M)?([0-9]+(\.[0-9]+)?S)?)?$'
     OR value !~ '[0-9]' THEN RETURN NULL; END IF;
  RETURN extract(epoch FROM value::interval);
EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow OR numeric_value_out_of_range THEN
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION playlist_duration_seconds(text) FROM PUBLIC;
ALTER TABLE import_item ADD COLUMN IF NOT EXISTS duration_seconds double precision
  GENERATED ALWAYS AS (playlist_duration_seconds(duration)) STORED;
CREATE INDEX IF NOT EXISTS import_item_video ON import_item(import_id, video_id);
