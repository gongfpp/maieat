CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, verifier TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS collections (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL, content TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shares (
  id TEXT PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, account_id TEXT REFERENCES accounts(id) ON DELETE CASCADE,
  guest_hash TEXT, content TEXT NOT NULL, created_at TEXT NOT NULL,
  CHECK ((account_id IS NULL) <> (guest_hash IS NULL))
);
CREATE INDEX IF NOT EXISTS shares_owner ON shares(account_id, guest_hash);
CREATE INDEX IF NOT EXISTS sessions_account ON sessions(account_id);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
CREATE INDEX IF NOT EXISTS shares_guest_owner ON shares(guest_hash, created_at);
CREATE TABLE IF NOT EXISTS collection_parts (
  owner_id TEXT NOT NULL REFERENCES collections(account_id) ON DELETE CASCADE,
  part INTEGER NOT NULL, content TEXT NOT NULL,
  PRIMARY KEY (owner_id, part)
);
CREATE TABLE IF NOT EXISTS share_parts (
  owner_id TEXT NOT NULL REFERENCES shares(id) ON DELETE CASCADE,
  part INTEGER NOT NULL, content TEXT NOT NULL,
  PRIMARY KEY (owner_id, part)
);
