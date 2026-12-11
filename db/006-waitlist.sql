-- Early access waitlist signups stored in the private playlist_app schema.
CREATE TABLE IF NOT EXISTS waitlist_signup (
  id uuid PRIMARY KEY,
  email text UNIQUE NOT NULL,
  playlist_size text,
  primary_goal text,
  source_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS waitlist_signup_created_at
  ON waitlist_signup(created_at DESC);

ALTER TABLE waitlist_signup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON waitlist_signup FROM PUBLIC;
