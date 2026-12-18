CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  created INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('contact', 'feedback')),
  project TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  visitor TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  retry_at INTEGER NOT NULL DEFAULT 0,
  lease TEXT,
  notified INTEGER
);
CREATE INDEX IF NOT EXISTS recent_visitor ON messages(visitor, created) WHERE visitor IS NOT NULL;
CREATE INDEX IF NOT EXISTS message_age ON messages(created);
CREATE INDEX IF NOT EXISTS pending_mail ON messages(retry_at, created) WHERE notified IS NULL;
CREATE INDEX IF NOT EXISTS active_lease ON messages(lease) WHERE lease IS NOT NULL;
CREATE INDEX IF NOT EXISTS stale_hash ON messages(created) WHERE visitor IS NOT NULL;
CREATE TABLE IF NOT EXISTS mail_status (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  last_poll INTEGER NOT NULL,
  available INTEGER NOT NULL
);
