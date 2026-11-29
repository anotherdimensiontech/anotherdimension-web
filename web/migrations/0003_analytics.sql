-- First-party, cookieless analytics. No IP addresses or personal data:
-- visitors are counted with a daily-rotating one-way hash, sessions with a per-tab random id.
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  day TEXT NOT NULL,
  vid TEXT,
  sid TEXT,
  type TEXT NOT NULL CHECK (type IN ('view', 'enter', 'chapter', 'sound', 'click', 'form')),
  path TEXT,
  value TEXT,
  ref TEXT,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  country TEXT,
  device TEXT,
  browser TEXT,
  os TEXT,
  lang TEXT
);
CREATE INDEX IF NOT EXISTS events_day ON events (day, type);
CREATE INDEX IF NOT EXISTS events_sid ON events (sid);
CREATE INDEX IF NOT EXISTS events_at ON events (at DESC);
