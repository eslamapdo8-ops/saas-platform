-- Migration: Add password_history table
-- Description: Stores previous password hashes to prevent password reuse.
--              Users cannot reuse their last 5 passwords.

CREATE TABLE IF NOT EXISTS password_history (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  password_hash VARCHAR(255) NOT NULL,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for fast lookups by user
CREATE INDEX IF NOT EXISTS password_history_user_id_idx
  ON password_history(user_id);
