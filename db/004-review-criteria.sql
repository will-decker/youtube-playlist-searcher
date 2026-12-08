ALTER TABLE library_playlist ADD COLUMN IF NOT EXISTS review_purpose text;
ALTER TABLE library_playlist ADD COLUMN IF NOT EXISTS purpose_revision integer NOT NULL DEFAULT 0;
ALTER TABLE library_playlist ADD COLUMN IF NOT EXISTS criteria_scan_token uuid;
ALTER TABLE library_playlist ADD COLUMN IF NOT EXISTS criteria_scan_until timestamptz;

-- Preserve purposes users already supplied. Do not seed unrelated playlists
-- from the old Framer-only default. Existing review results remain unchanged.
UPDATE library_playlist p SET review_purpose=r.purpose,purpose_revision=1
FROM (SELECT DISTINCT ON (user_id,playlist_id) user_id,playlist_id,purpose
      FROM ai_review_run ORDER BY user_id,playlist_id,created_at DESC) r
WHERE p.user_id=r.user_id AND p.youtube_id=r.playlist_id
  AND p.review_purpose IS NULL AND p.purpose_revision=0
  AND (p.title ILIKE '%framer%' OR r.purpose NOT LIKE 'Build current Framer websites.%');
