/**
 * Schema migration from user_version 8 to 9: party aliases and transaction
 * provenance. Input: an open SQLite database. Output: none. Side effects:
 * creates the alias table and party_name column, then sets user_version = 9.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';

/** Indexes and alias table added in version 9; the column is added separately. */
export const MIGRATION_TO_9 = `
CREATE INDEX IF NOT EXISTS transactions_by_party_name ON transactions(party_name);
CREATE TABLE IF NOT EXISTS party_aliases (
  party_id TEXT NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
  name TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS party_aliases_name_key
  ON party_aliases(lower(trim(name)));
CREATE INDEX IF NOT EXISTS party_aliases_by_party ON party_aliases(party_id);
`;

/**
 * Bring an existing version-8 database up to version 9.
 * Inputs: open Database. Output: none. Side effects: alters the schema and
 * bumps PRAGMA user_version. No-op on databases already at version 9+.
 */
export function applyMigration9(db: Database): void {
  const version: number = Number(db.selectValue('PRAGMA user_version'));
  if (version >= 9) return;

  // Check the column before ALTER so re-running this migration is safe.
  const hasPartyName: unknown = db.selectValue(
    "SELECT count(*) FROM pragma_table_info('transactions') WHERE name='party_name'",
  );
  if (Number(hasPartyName) === 0) {
    db.exec('ALTER TABLE transactions ADD COLUMN party_name TEXT');
  }

  db.exec(MIGRATION_TO_9);
  db.exec('PRAGMA user_version = 9');
}
