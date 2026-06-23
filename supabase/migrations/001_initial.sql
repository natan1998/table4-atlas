-- Enable pg_trgm for fuzzy text search
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Episodes
CREATE TABLE episodes (
  id SERIAL PRIMARY KEY,
  number INTEGER,
  title TEXT NOT NULL,
  date DATE NOT NULL,
  youtube_id TEXT NOT NULL UNIQUE,
  youtube_url TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX episodes_date_idx ON episodes(date DESC);
CREATE INDEX episodes_number_idx ON episodes(number);

-- Topics
CREATE TABLE topics (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  aliases TEXT[] NOT NULL DEFAULT '{}',
  category TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX topics_aliases_gin ON topics USING GIN(aliases);
CREATE INDEX topics_name_trgm ON topics USING GIN(name gin_trgm_ops);

-- Mentions (each topic occurrence in a specific block)
CREATE TABLE mentions (
  id SERIAL PRIMARY KEY,
  episode_id INTEGER NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  block_start TEXT NOT NULL,
  block_start_seconds INTEGER NOT NULL,
  context_snippet TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX mentions_topic_id_idx ON mentions(topic_id);
CREATE INDEX mentions_episode_id_idx ON mentions(episode_id);
