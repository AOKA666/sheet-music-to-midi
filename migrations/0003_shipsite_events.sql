-- The measurement kit's events, in the table Shipsite and QA read
-- (owner-accounts.md: a visitor's page_view, task_start, task_complete,
-- task_error, export, paywall_shown and cta_click; only the Worker's own code
-- writes purchase, refund, checkout_started and checkout_completed).
--
-- The earlier 0001 table (site_events) was the wrong name: nothing reads it, so
-- every funnel step counted 0. This is the contract's table and columns.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL DEFAULT '',
  props TEXT NOT NULL DEFAULT '{}',
  occurred_at TEXT NOT NULL,
  sid TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS shipsite_events_occurred_at
  ON shipsite_events (occurred_at);

CREATE INDEX IF NOT EXISTS shipsite_events_name_occurred_at
  ON shipsite_events (name, occurred_at);
