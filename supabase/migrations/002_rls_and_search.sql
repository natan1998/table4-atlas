-- Run this in Supabase SQL Editor if topics page shows empty

-- 1. Allow public (anon) reads on all tables
ALTER TABLE episodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE mentions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public read episodes" ON episodes FOR SELECT TO anon USING (true);
CREATE POLICY "public read topics"   ON topics   FOR SELECT TO anon USING (true);
CREATE POLICY "public read mentions" ON mentions FOR SELECT TO anon USING (true);

-- 2. Case-insensitive alias search function
CREATE OR REPLACE FUNCTION search_topics(query TEXT)
RETURNS SETOF topics AS $$
  SELECT * FROM topics
  WHERE name ILIKE '%' || query || '%'
     OR EXISTS (
       SELECT 1 FROM unnest(aliases) AS alias
       WHERE alias ILIKE '%' || query || '%'
     )
  ORDER BY name
  LIMIT 20;
$$ LANGUAGE SQL STABLE;

-- 3. Top topics by mention count (for homepage suggestions)
CREATE OR REPLACE FUNCTION get_top_topics(limit_val INT DEFAULT 12)
RETURNS SETOF topics AS $$
  SELECT t.*
  FROM topics t
  JOIN (
    SELECT topic_id, COUNT(*) AS cnt
    FROM mentions
    GROUP BY topic_id
    ORDER BY cnt DESC
    LIMIT limit_val
  ) ranked ON t.id = ranked.topic_id
  ORDER BY ranked.cnt DESC;
$$ LANGUAGE SQL STABLE;
