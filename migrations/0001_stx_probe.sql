CREATE TABLE IF NOT EXISTS stx_probe_pairings (
  key_hash TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  device_authenticated_at TEXT,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_stx_probe_pairings_expiry
  ON stx_probe_pairings (expires_at);

CREATE TABLE IF NOT EXISTS stx_probe_batches (
  workspace_id TEXT NOT NULL,
  batch_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  accepted INTEGER NOT NULL,
  received_at TEXT NOT NULL,
  events_json TEXT,
  acknowledged_at TEXT,
  expires_at INTEGER,
  PRIMARY KEY (workspace_id, batch_id)
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS idx_stx_probe_batches_pending
  ON stx_probe_batches (workspace_id, acknowledged_at, received_at);
