-- Topic System Redesign
-- Run this in Supabase SQL Editor BEFORE re-importing episodes.

-- 1. Add Hebrew / English name columns to topics
ALTER TABLE topics ADD COLUMN IF NOT EXISTS name_he TEXT;
ALTER TABLE topics ADD COLUMN IF NOT EXISTS name_en TEXT;

-- 2. Add role + summary to mentions; make context_snippet nullable (deprecated)
ALTER TABLE mentions ALTER COLUMN context_snippet DROP NOT NULL;
ALTER TABLE mentions ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'secondary';
ALTER TABLE mentions ADD COLUMN IF NOT EXISTS summary TEXT;

-- 3. Index for role-based filtering on topic pages
CREATE INDEX IF NOT EXISTS mentions_role_idx ON mentions(role);

-- 4. Updated search function — now checks name_he and name_en too
CREATE OR REPLACE FUNCTION search_topics(query TEXT)
RETURNS SETOF topics AS $$
  SELECT * FROM topics
  WHERE name    ILIKE '%' || query || '%'
     OR name_he ILIKE '%' || query || '%'
     OR name_en ILIKE '%' || query || '%'
     OR EXISTS (
       SELECT 1 FROM unnest(aliases) AS alias
       WHERE alias ILIKE '%' || query || '%'
     )
  ORDER BY name
  LIMIT 20;
$$ LANGUAGE SQL STABLE;
