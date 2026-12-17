CREATE TABLE workspaces (id TEXT PRIMARY KEY, name TEXT NOT NULL) STRICT;
CREATE TABLE users (
  id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  name TEXT NOT NULL, email TEXT NOT NULL, password TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('owner', 'staff')), active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (workspace_id, id)
) STRICT;
CREATE UNIQUE INDEX active_email ON users(email) WHERE active = 1;
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
) STRICT;
CREATE TABLE invites (
  id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  email TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL,
  UNIQUE(workspace_id, email)
) STRICT;
CREATE TABLE clinics (
  id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  name TEXT NOT NULL, address TEXT NOT NULL, notes TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0,
  UNIQUE(workspace_id, id)
) STRICT;
CREATE TABLE entries (
  id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, clinic_id TEXT NOT NULL,
  patient TEXT NOT NULL, phone TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount BETWEEN 0 AND 99999999999),
  method TEXT NOT NULL CHECK(method IN ('Cash', 'GPay', 'PhonePe', 'Paytm', 'Card', 'Bank Transfer', 'Other')),
  occurred_at TEXT NOT NULL, notes TEXT NOT NULL, created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  FOREIGN KEY (workspace_id, clinic_id) REFERENCES clinics(workspace_id, id),
  FOREIGN KEY (workspace_id, created_by) REFERENCES users(workspace_id, id),
  FOREIGN KEY (workspace_id, updated_by) REFERENCES users(workspace_id, id)
) STRICT;
CREATE INDEX entries_by_date ON entries(workspace_id, occurred_at);
