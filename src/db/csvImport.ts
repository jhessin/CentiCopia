/**
 * Applies parsed CSV rows to SQLite. Input is a mode plus typed rows from
 * src/core/csv; output is counts for the status message. The worker is the only
 * caller, because this file owns SQL that must run inside one DB transaction.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';
import { normalizeAccountName } from '../core/accounts';
import {
  DEFAULT_EXPENSE_CATEGORY_ID,
  DEFAULT_INCOME_CATEGORY_ID,
} from '../core/categories';
import { csvDuplicateKey, type CsvRow } from '../core/csv';
import {
  DEFAULT_BUDGET_ID,
  EXPENSES_ACCOUNT_ID,
  INCOME_ACCOUNT_ID,
  isBalanced,
  OPENING_BALANCES_ACCOUNT_ID,
} from '../core/ledger';
import { applyOpeningBalanceFromRows } from './csvOpeningBalance';
import { rowEntries, type CsvImportCounters } from './csvImportSupport';
import type { CsvImportResult } from './types';

/** Delete user-created records while keeping protected system records. */
function clearUserData(db: Database): void {
  db.exec('DELETE FROM entries');
  db.exec('DELETE FROM transactions');
  db.exec('DELETE FROM budget_allocations');
  db.exec('DELETE FROM goals');
  db.exec('DELETE FROM party_aliases');
  db.exec('DELETE FROM parties');
  db.exec(
    `DELETE FROM categories
     WHERE id NOT IN ('${DEFAULT_EXPENSE_CATEGORY_ID}', '${DEFAULT_INCOME_CATEGORY_ID}')`,
  );
  db.exec(
    `DELETE FROM accounts
     WHERE id NOT IN ('${INCOME_ACCOUNT_ID}', '${EXPENSES_ACCOUNT_ID}', '${OPENING_BALANCES_ACCOUNT_ID}')`,
  );
}

/** Build duplicate keys already stored, one per real user account leg. */
function storedDuplicateKeys(db: Database): Set<string> {
  const rows: unknown[] = db.selectObjects(`
    SELECT t.occurred_on, t.memo, a.name AS account_name,
           ABS(e.amount_cents) AS amount_cents
    FROM entries e
    JOIN transactions t ON t.id = e.transaction_id
    JOIN accounts a ON a.id = e.account_id
    WHERE a.type IN ('asset', 'liability')
      AND a.id NOT IN ('${INCOME_ACCOUNT_ID}', '${EXPENSES_ACCOUNT_ID}', '${OPENING_BALANCES_ACCOUNT_ID}')
  `);

  const keys: Set<string> = new Set();
  for (const item of rows) {
    const row = item as Record<string, unknown>;
    keys.add(
      [
        String(row.account_name ?? '')
          .trim()
          .toLowerCase(),
        String(row.occurred_on ?? ''),
        String(Number(row.amount_cents ?? 0)),
        String(row.memo ?? '')
          .trim()
          .toLowerCase(),
      ].join('|'),
    );
  }
  return keys;
}

/**
 * Import rows in one SQL transaction. Replace clears user data first; merge
 * adds to current data. Duplicates are skipped and counted, not overwritten.
 */
export function applyCsvImport(
  db: Database,
  mode: 'replace' | 'merge',
  rows: readonly CsvRow[],
): CsvImportResult {
  const counters: CsvImportCounters = {
    imported: 0,
    skippedDuplicates: 0,
    accountsCreated: 0,
    partiesCreated: 0,
    categoriesCreated: 0,
  };

  db.transaction((): void => {
    if (mode === 'replace') clearUserData(db);

    // Track accounts created during this import so we can set an opening
    // balance from a mapped Balance column (only for newly created accounts).
    // Keep the rows actually imported (not duplicates) so the opening-balance
    // math matches the inserted ledger entries, including transfer legs.
    const createdAccounts: Map<string, string> = new Map();
    const importedRows: CsvRow[] = [];
    const seen: Set<string> = storedDuplicateKeys(db);
    for (const row of rows) {
      const key: string = csvDuplicateKey(row);
      if (seen.has(key)) {
        counters.skippedDuplicates += 1;
        continue;
      }
      seen.add(key);

      const resolved = rowEntries(db, row, counters);
      if (!isBalanced(resolved.entries.map((entry) => entry.amountCents))) {
        throw new Error('CSV produced an unbalanced transaction.');
      }
      if (resolved.accountCreated) {
        createdAccounts.set(
          normalizeAccountName(row.accountName).toLowerCase(),
          resolved.accountId,
        );
      }
      importedRows.push(row);

      const transactionId: string = crypto.randomUUID();
      db.exec({
        sql: `INSERT INTO transactions (id, occurred_on, status, memo, party_id, party_name)
              VALUES (?, ?, ?, ?, ?, ?)`,
        bind: [
          transactionId,
          row.date,
          row.status,
          row.memo,
          resolved.partyId,
          resolved.partyName,
        ],
      });

      for (const entry of resolved.entries) {
        db.exec({
          sql: `INSERT INTO entries
                  (id, transaction_id, account_id, amount_cents, budget_id, category_id)
                VALUES (?, ?, ?, ?, ?, ?)`,
          bind: [
            crypto.randomUUID(),
            transactionId,
            entry.accountId,
            entry.amountCents,
            DEFAULT_BUDGET_ID,
            entry.categoryId ?? null,
          ],
        });
      }

      counters.imported += 1;
    }

    // After rows are inserted, compute opening balances from the Balance column
    // for accounts that were created by this import.
    for (const [name, accountId] of createdAccounts) {
      applyOpeningBalanceFromRows(db, accountId, name, importedRows);
    }
  });

  return counters;
}
