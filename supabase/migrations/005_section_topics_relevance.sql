-- Add relevance column to section_topics: 'core' = main subject, 'related' = supporting mention
ALTER TABLE section_topics ADD COLUMN IF NOT EXISTS relevance TEXT NOT NULL DEFAULT 'core';
