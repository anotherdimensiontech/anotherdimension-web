-- Founder passcodes (PBKDF2 hashes only) and sign-in rate limiting.
CREATE TABLE IF NOT EXISTS founder_auth (
  email TEXT PRIMARY KEY,
  hash TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS login_attempts (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);
