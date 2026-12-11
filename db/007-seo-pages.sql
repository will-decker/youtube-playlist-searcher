-- Programmatic & Harbor-synced SEO guides and landing pages.
-- Server-owned table in the private playlist_app schema with RLS enabled.
CREATE TABLE IF NOT EXISTS seo_page (
  id text PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  kind text NOT NULL CHECK (kind IN ('guide', 'landing_page')),
  title text NOT NULL,
  meta_description text NOT NULL DEFAULT '',
  html_content text NOT NULL,
  word_count integer NOT NULL DEFAULT 0,
  source text NOT NULL DEFAULT 'harbor',
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published')),
  published_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS seo_page_published_idx
  ON seo_page(status, published_at DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS seo_page_kind_status_idx
  ON seo_page(kind, status, published_at DESC);

ALTER TABLE seo_page ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON seo_page FROM PUBLIC;
