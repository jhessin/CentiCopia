-- Fix transactions table to use planned/pending/posted (no void) with planned default.
CREATE TABLE transactions_rebuilt (
  id TEXT PRIMARY KEY,
  occurred_on TEXT NOT NULL,
  party_id TEXT REFERENCES parties(id) ON DELETE RESTRICT,
  memo TEXT,
  status TEXT NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','pending','posted')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO transactions_rebuilt
  (id, occurred_on, party_id, memo, status, created_at, updated_at)
SELECT
  t.id,
  t.occurred_on,
  t.party_id,
  t.memo,
  CASE
    WHEN t.status = 'void' THEN 'planned'
    WHEN t.status IN ('planned', 'pending', 'posted') THEN t.status
    ELSE 'planned'
  END,
  t.created_at,
  t.updated_at
FROM transactions t;
DROP TABLE transactions;
ALTER TABLE transactions_rebuilt RENAME TO transactions;
CREATE INDEX IF NOT EXISTS transactions_by_party ON transactions(party_id);
