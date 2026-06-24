-- Sections Redesign
-- Run in Supabase SQL Editor BEFORE re-importing episodes.

-- 1. Add type to topics (country / person / company / technology / concept / organization / other)
ALTER TABLE topics ADD COLUMN IF NOT EXISTS type TEXT;

-- 2. Sections — one row per discussion block per episode
CREATE TABLE IF NOT EXISTS sections (
  id                  SERIAL PRIMARY KEY,
  episode_id          INTEGER NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  title_he            TEXT NOT NULL,
  title_en            TEXT NOT NULL,
  summary             TEXT,
  block_start         TEXT NOT NULL,
  block_start_seconds INTEGER NOT NULL,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS sections_episode_id_idx ON sections(episode_id);

-- 3. section_topics — many-to-many: which entities appear in which sections
CREATE TABLE IF NOT EXISTS section_topics (
  id         SERIAL PRIMARY KEY,
  section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  topic_id   INTEGER NOT NULL REFERENCES topics(id)   ON DELETE CASCADE,
  UNIQUE(section_id, topic_id)
);

CREATE INDEX IF NOT EXISTS section_topics_topic_id_idx   ON section_topics(topic_id);
CREATE INDEX IF NOT EXISTS section_topics_section_id_idx ON section_topics(section_id);

-- 4. RLS
ALTER TABLE sections      ENABLE ROW LEVEL SECURITY;
ALTER TABLE section_topics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public read sections"       ON sections       FOR SELECT TO anon USING (true);
CREATE POLICY "public read section_topics" ON section_topics FOR SELECT TO anon USING (true);

-- 5. Update get_top_topics to count section appearances
CREATE OR REPLACE FUNCTION get_top_topics(limit_val INT DEFAULT 12)
RETURNS SETOF topics AS $$
  SELECT t.*
  FROM topics t
  JOIN (
    SELECT topic_id, COUNT(DISTINCT section_id) AS cnt
    FROM section_topics
    GROUP BY topic_id
    ORDER BY cnt DESC
    LIMIT limit_val
  ) ranked ON t.id = ranked.topic_id
  ORDER BY ranked.cnt DESC;
$$ LANGUAGE SQL STABLE;

-- Note: mentions table is no longer written to after this migration.
-- It can be dropped once you confirm the new system is working:
-- DROP TABLE mentions;
