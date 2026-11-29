-- Founders' dashboard: tracker items, change log, agents and approvals.
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,            -- N-01, MS-01, LEG-01, BRD-01, TCH-01, EVT-01
  workstream TEXT NOT NULL,
  category TEXT,
  title TEXT NOT NULL,
  detail TEXT,
  owner TEXT,
  support TEXT,
  priority TEXT,
  phase TEXT,
  status TEXT NOT NULL DEFAULT 'Not Started' CHECK (status IN ('Not Started', 'In Progress', 'Completed', 'Blocked')),
  target TEXT,                    -- as written in the tracker
  target_date TEXT,               -- ISO date used for overdue checks
  est_cost INTEGER,
  actual_cost INTEGER,
  remarks TEXT,
  notes TEXT,
  agent TEXT,
  updated_at TEXT,
  updated_by TEXT
);
CREATE INDEX IF NOT EXISTS items_ws ON items (workstream, status);

CREATE TABLE IF NOT EXISTS changelog (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,            -- founder email or agent id
  item_id TEXT,
  field TEXT,
  old_value TEXT,
  new_value TEXT,
  note TEXT
);
CREATE INDEX IF NOT EXISTS changelog_at ON changelog (at DESC);

CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  layer TEXT NOT NULL CHECK (layer IN ('head', 'lead', 'senior')),
  reports_to TEXT,
  human TEXT,                     -- the person who approves this agent's work
  mandate TEXT,
  status TEXT NOT NULL DEFAULT 'designed',
  model TEXT NOT NULL DEFAULT 'workers-ai (free)',
  last_run TEXT
);

-- Agents never change anything directly: they file proposals that a founder approves or rejects.
CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  agent TEXT NOT NULL,
  item_id TEXT,
  summary TEXT NOT NULL,
  proposal TEXT NOT NULL,         -- JSON: {"field": "...", "value": "..."} or free text
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  decided_by TEXT,
  decided_at TEXT
);
CREATE INDEX IF NOT EXISTS approvals_status ON approvals (status, created_at DESC);
