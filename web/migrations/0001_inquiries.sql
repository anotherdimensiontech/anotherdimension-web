-- Guestlist requests and business enquiries from the website form.
-- Personal data under the DPDP Act: keep only what the form needs; no IP addresses.
CREATE TABLE IF NOT EXISTS inquiries (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('guestlist', 'business')),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  city TEXT,
  instagram TEXT,
  birth_year INTEGER,
  referral TEXT,
  company TEXT,
  enquiry TEXT,
  event_date TEXT,
  scale TEXT,
  message TEXT,
  consent_at TEXT NOT NULL,
  country TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  owner TEXT,
  notes TEXT
);
CREATE INDEX IF NOT EXISTS inquiries_created ON inquiries (created_at DESC);
CREATE INDEX IF NOT EXISTS inquiries_kind_status ON inquiries (kind, status);
