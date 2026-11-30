-- Link transfer legs to their peer account and transactions to income sources.
ALTER TABLE transactions ADD COLUMN transfer_peer_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL;
ALTER TABLE transactions ADD COLUMN income_source_id TEXT REFERENCES income_sources(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_transactions_source ON transactions(income_source_id);
