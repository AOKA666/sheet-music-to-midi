-- The site's own D1: the contact form's messages and the measurement kit's
-- events. Nothing a visitor brings to the tool is stored here: the score is
-- read in their browser.
CREATE TABLE IF NOT EXISTS contact_messages (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  page TEXT,
  user_agent TEXT
);

CREATE INDEX IF NOT EXISTS contact_messages_created_at ON contact_messages (created_at);

CREATE TABLE IF NOT EXISTS site_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  sid TEXT
);

CREATE INDEX IF NOT EXISTS site_events_name_created_at ON site_events (name, created_at);
