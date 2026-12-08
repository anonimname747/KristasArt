CREATE TABLE IF NOT EXISTS artwork (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description_en TEXT NOT NULL DEFAULT '',
  description_ru TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS artwork_image (
  work_id TEXT NOT NULL REFERENCES artwork(id),
  kind TEXT NOT NULL CHECK (kind IN ('art', 'room')),
  mime TEXT NOT NULL,
  content BLOB NOT NULL,
  PRIMARY KEY (work_id, kind)
);
CREATE TABLE IF NOT EXISTS hidden_artwork (id TEXT PRIMARY KEY);
