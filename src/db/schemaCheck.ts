/**
 * Schema validity check shared by startup and snapshot validation.
 * Input: an open SQLite database. Output: true when the tables and columns
 * this app depends on are present. Side effects: none (read-only queries).
 * Extracted from init.ts so a restored snapshot is held to exactly the same
 * standard as the live database at startup.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';

/**
 * Check the schema shape the app requires.
 * Input: open database. Output: boolean. Any query failure (for example a
 * corrupt file SQLite cannot read) counts as invalid, never as an exception
 * the caller has to handle separately.
 */
export function isSchemaValid(db: Database): boolean {
  try {
    const hasParties = db.selectValue(
      "SELECT count(*) FROM sqlite_master WHERE type='table' AND name='parties'",
    );
    if (Number(hasParties) !== 1) return false;
    const hasIsDefault = db.selectValue(
      "SELECT count(*) FROM pragma_table_info('categories') WHERE name='is_default'",
    );
    if (Number(hasIsDefault) !== 1) return false;
    const hasPayee = db.selectValue(
      "SELECT count(*) FROM pragma_table_info('transactions') WHERE name='payee'",
    );
    if (Number(hasPayee) !== 0) return false;
    const hasPartyId = db.selectValue(
      "SELECT count(*) FROM pragma_table_info('transactions') WHERE name='party_id'",
    );
    if (Number(hasPartyId) !== 1) return false;
    return true;
  } catch {
    return false;
  }
}
