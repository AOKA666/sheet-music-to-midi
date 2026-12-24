-- Accounts, checkout and metering (backend-contract.md migration 001_init,
-- extended for Waffo orders, packs and the cloud ledger).
-- shipsite_sessions: the QA interop shape (id, token_hash = the token's
-- SHA-256 hex, user_sub, user_email, expires_at) behind the shipsite_session
-- cookie. Retention: delete on expiry.

CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  plan TEXT NOT NULL,
  period TEXT NOT NULL DEFAULT 'none',
  status TEXT NOT NULL,
  amount_usd REAL,
  currency TEXT NOT NULL DEFAULT 'usd',
  provider TEXT NOT NULL DEFAULT 'waffo',
  provider_order_id TEXT,
  merchant_reference TEXT NOT NULL UNIQUE,
  mode TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  granted_at TEXT,
  ended_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_orders_account ON orders(account_id);
CREATE INDEX IF NOT EXISTS idx_orders_provider ON orders(provider_order_id);

CREATE TABLE IF NOT EXISTS usage_counts (
  account_id TEXT NOT NULL,
  period TEXT NOT NULL,
  cloud_pages_used INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account_id, period)
);

-- The granted state of a purchase: one row per account and purchase kind.
-- kind 'pack' (Boost Pack) never expires; kind 'subscription' holds the
-- current period's allowance and expires at period_end unless renewed.
CREATE TABLE IF NOT EXISTS entitlements (
  account_id TEXT NOT NULL,
  tier_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  period_start TEXT,
  period_end TEXT,
  pages_total INTEGER NOT NULL DEFAULT 0,
  pages_used INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  expires_at TEXT,
  provider_order_id TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (account_id, tier_id, kind)
);

-- One row per cloud enhancement job: the metering ledger the spend guardrail
-- and the owner's provider bill are checked against. Failed calls are recorded
-- here (they cost the owner nothing against the visitor's allowance but count
-- toward the daily cap).
CREATE TABLE IF NOT EXISTS cloud_ledger (
  id TEXT PRIMARY KEY,
  account_id TEXT,
  job_id TEXT,
  pages INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  cost_usd REAL,
  occurred_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cloud_ledger_day ON cloud_ledger(occurred_at);
