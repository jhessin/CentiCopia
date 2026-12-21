/**
 * Shared SQL fragments and row readers for the database worker.
 * Inputs: an open SQLite Database and raw query rows. Output: typed summary
 * rows used by handlers. Depends on transaction.mapper for row validation.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';
import { OPENING_BALANCES_ACCOUNT_ID } from '../core/ledger';
import { mapTransactions, isTransactionRow } from './transaction.mapper';
import type { TransactionRow } from './transaction.mapper';
import type { TransactionSummary } from './types';

/** Selects account columns plus computed cleared/projected balances. */
export const ACCOUNT_SELECT: string = `
  SELECT
    a.id, a.name, a.type, a.subtype, a.opening_date,
    a.is_hidden, a.is_archived, a.created_at,
    COALESCE(SUM(CASE WHEN e.status = 'posted' THEN e.amount_cents ELSE 0 END), 0) AS cleared_balance_cents,
    COALESCE(SUM(e.amount_cents), 0) AS projected_balance_cents
  FROM accounts a
  LEFT JOIN (
    SELECT en.account_id, en.amount_cents, t.status
    FROM entries en
    JOIN transactions t ON t.id = en.transaction_id
  ) e ON e.account_id = a.id
`;

/**
 * Selects transaction legs with account/party/category names.
 * Excludes opening-balance entries tied to the opening-balances equity account.
 */
export const TRANSACTION_SELECT: string = `
  SELECT
    t.id, t.occurred_on, t.status, t.memo,
    p.name AS party_name,
    e.account_id, a.name AS account_name, a.type AS account_type,
    e.amount_cents, c.name AS category_name
  FROM transactions t
  JOIN entries e ON e.transaction_id = t.id
  JOIN accounts a ON a.id = e.account_id
  LEFT JOIN categories c ON c.id = e.category_id
  LEFT JOIN parties p ON p.id = t.party_id
  WHERE NOT EXISTS (
    SELECT 1 FROM entries opening
    WHERE opening.transaction_id = t.id
      AND opening.account_id = ?
  )
`;

/** Validates raw rows into typed transaction rows, throwing on bad shape. */
export function toTransactionRows(rows: readonly unknown[]): TransactionRow[] {
  return rows.map((row: unknown): TransactionRow => {
    if (!isTransactionRow(row)) {
      throw new Error('Unexpected transaction row shape.');
    }
    return row;
  });
}

/** Reads one transaction by id and returns its UI summary. */
export function readTransactionSummary(
  db: Database,
  transactionId: string,
): TransactionSummary {
  const rows: unknown[] = db.selectObjects(
    `${TRANSACTION_SELECT} AND t.id = ?`,
    [OPENING_BALANCES_ACCOUNT_ID, transactionId],
  );
  const created: TransactionSummary | undefined = mapTransactions(
    toTransactionRows(rows),
  )[0];

  if (created === undefined) {
    throw new Error('Transaction not found after save.');
  }

  return created;
}
