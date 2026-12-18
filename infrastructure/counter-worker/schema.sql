-- D1 table for the counter Worker; apply with: npx wrangler d1 execute cadendengel-counters --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS counters (id TEXT PRIMARY KEY, value INTEGER NOT NULL DEFAULT 0, updated_at TEXT);
