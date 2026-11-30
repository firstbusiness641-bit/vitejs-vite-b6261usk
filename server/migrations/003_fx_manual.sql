-- Per-user manual FX overrides. Provider rates live in fx_rates (USD base).
CREATE TABLE IF NOT EXISTS fx_manual_rates (
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  base TEXT NOT NULL,
  quote TEXT NOT NULL,
  rate REAL NOT NULL CHECK (rate > 0),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, base, quote)
);
