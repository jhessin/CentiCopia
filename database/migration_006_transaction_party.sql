-- Statuses go planned -> pending -> posted; 'void' is retired.
CREATE TABLE transactions_rebuilt (
  id TEXT PRIMARY KEY,
  occurred_on TEXT NOT NULL,
  party_id TEXT REFERENCES parties(id) ON DELETE RESTRICT,
  payee TEXT,
  memo TEXT,
  status TEXT NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','pending','posted')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO transactions_rebuilt
  (id, occurred_on, party_id, payee, memo, status, created_at, updated_at)
SELECT id, occurred_on, NULL, payee, memo,
  CASE status WHEN 'void' THEN 'planned' ELSE status END,
  created_at, updated_at
FROM transactions;
DROP TABLE transactions;
ALTER TABLE transactions_rebuilt RENAME TO transactions;
CREATE INDEX IF NOT EXISTS transactions_by_party ON transactions(party_id);
