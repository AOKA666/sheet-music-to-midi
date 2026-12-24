-- The account rows sign-in reads and writes. shipsite_sessions (0004) holds
-- the browser sessions; this table holds the account each session points at:
-- email + password hash for the site's own sign-in, provider "google" rows for
-- the OAuth accounts once GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are on the
-- Worker. Passwords are stored only as PBKDF2-SHA-256 hashes, never in clear.

CREATE TABLE IF NOT EXISTS accounts (
  sub TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  provider TEXT NOT NULL DEFAULT 'password',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_accounts_email ON accounts(email);
