CREATE TABLE workspaces (id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE users (
  id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  name TEXT NOT NULL, email TEXT NOT NULL, password TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'staff')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  UNIQUE (workspace_id, id)
);
CREATE UNIQUE INDEX active_email ON users(email) WHERE active = 1;
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  expires BIGINT NOT NULL CHECK (expires BETWEEN 0 AND 9007199254740991)
);
CREATE INDEX sessions_by_user ON sessions(user_id);
CREATE TABLE invites (
  id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  email TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
  expires BIGINT NOT NULL CHECK (expires BETWEEN 0 AND 9007199254740991),
  UNIQUE (workspace_id, email)
);
CREATE TABLE clinics (
  id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  name TEXT NOT NULL, address TEXT NOT NULL, notes TEXT NOT NULL,
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
  UNIQUE (workspace_id, id)
);
CREATE TABLE entries (
  id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, clinic_id TEXT NOT NULL,
  patient TEXT NOT NULL, phone TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK (amount BETWEEN 0 AND 99999999999),
  method TEXT NOT NULL CHECK (method IN ('Cash', 'GPay', 'PhonePe', 'Paytm', 'Card', 'Bank Transfer', 'Other')),
  occurred_at TIMESTAMPTZ NOT NULL, notes TEXT NOT NULL, created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL,
  FOREIGN KEY (workspace_id, clinic_id) REFERENCES clinics(workspace_id, id),
  FOREIGN KEY (workspace_id, created_by) REFERENCES users(workspace_id, id),
  FOREIGN KEY (workspace_id, updated_by) REFERENCES users(workspace_id, id)
);
CREATE INDEX entries_by_date ON entries(workspace_id, occurred_at);
CREATE TABLE sqlite_imports (
  version INTEGER PRIMARY KEY CHECK (version = 1), completed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
