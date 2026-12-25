/**
 * Reset handler for the worker. Input: resetData request. Output:
 * resetCompleted response. Side effects: clears user tables and restores the
 * two protected default categories inside one SQLite transaction.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';
import type { DatabaseRequest, DatabaseResponse } from '../protocol';

/**
 * Erase user data while keeping system accounts and default categories.
 * Inputs: open database and typed resetData request. Output: DatabaseResponse.
 */
export function handleResetData(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'resetData' }>,
): DatabaseResponse {
  db.transaction((): void => {
    db.exec('DELETE FROM entries');
    db.exec('DELETE FROM transactions');
    db.exec('DELETE FROM budget_allocations');
    db.exec('DELETE FROM goals');
    db.exec('DELETE FROM party_aliases');
    db.exec('DELETE FROM parties');
    db.exec(
      "DELETE FROM categories WHERE id NOT IN ('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000202')",
    );
    db.exec(
      "UPDATE categories SET name = 'Uncategorized', is_default = 1, is_archived = 0 WHERE id IN ('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000202')",
    );
    db.exec(
      "DELETE FROM accounts WHERE id NOT IN ('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000103')",
    );
  });

  return { id: request.id, type: 'resetCompleted' };
}
