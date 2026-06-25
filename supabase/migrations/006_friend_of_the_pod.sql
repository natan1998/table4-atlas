-- Mark topics that have been called "friend of the pod" on the podcast
ALTER TABLE topics
  ADD COLUMN IF NOT EXISTS is_friend_of_pod boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS topics_friend_of_pod_idx
  ON topics (is_friend_of_pod)
  WHERE is_friend_of_pod = true;
