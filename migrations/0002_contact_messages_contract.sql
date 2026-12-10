-- The owner's Studio inbox reads this table in production, so it must match
-- the backend contract's shape (shipsite_contact_messages) exactly:
--   id "msg_" + 16 lowercase hex, path the page it came from, payload a JSON
--   object holding name/email/message, created_at an ISO time.
-- The free-form contact_messages table from 0001 stays as an archive of the
-- handful of rows written before this shape existed; the Worker writes here.
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS shipsite_contact_messages_created_at
  ON shipsite_contact_messages (created_at);
