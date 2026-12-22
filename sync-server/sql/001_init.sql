-- dsh-sticky-sync schema (PostgreSQL 13+; tested on PostgreSQL 15)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS sync_walls (
  owner_id    TEXT PRIMARY KEY,
  rev         BIGINT NOT NULL DEFAULT 0,
  tasks       JSONB  NOT NULL DEFAULT '[]'::jsonb,
  trash       JSONB  NOT NULL DEFAULT '[]'::jsonb,
  label_defs  JSONB  NOT NULL DEFAULT '{}'::jsonb,
  workspaces  JSONB  NOT NULL DEFAULT '[]'::jsonb,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sync_tokens (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id     TEXT NOT NULL DEFAULT 'default',
  device_name  TEXT NOT NULL,
  token_hash   TEXT NOT NULL UNIQUE,
  scope        TEXT NOT NULL CHECK (scope IN ('rw', 'ro')) DEFAULT 'rw',
  revoked_at   TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sync_tokens_owner
  ON sync_tokens (owner_id)
  WHERE revoked_at IS NULL;

-- Optional operation audit trail (the service writes one row per successful /sync/op)
CREATE TABLE IF NOT EXISTS sync_audit_logs (
  id         BIGSERIAL PRIMARY KEY,
  owner_id   TEXT NOT NULL,
  token_id   UUID REFERENCES sync_tokens(id),
  op         TEXT NOT NULL,
  client_ip  TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sync_audit_logs_owner_created
  ON sync_audit_logs (owner_id, created_at DESC);

-- Default wall
INSERT INTO sync_walls (owner_id) VALUES ('default') ON CONFLICT DO NOTHING;
