/**
 * Transaction handlers for the worker. Inputs: transaction request payloads.
 * Output: DatabaseResponse messages. Side effects: reads/writes transactions
 * and their balanced entries.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';
import { isBalanced, OPENING_BALANCES_ACCOUNT_ID } from '../../core/ledger';
import type { DatabaseRequest, DatabaseResponse } from '../protocol';
import type { CreateTransactionInput, TransactionSummary } from '../types';
import { mapTransactions } from '../transaction.mapper';
import {
  TRANSACTION_SELECT,
  readTransactionSummary,
  toTransactionRows,
} from '../queries';
import {
  insertEntry,
  insertTransaction,
  insertTransactionRow,
  transactionEntries,
  transactionPartyId,
  validateTransactionInput,
} from '../transactions';

export function handleGetTransactions(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'getTransactions' }>,
): DatabaseResponse {
  const rows: unknown[] = db.selectObjects(
    `${TRANSACTION_SELECT} ORDER BY t.occurred_on DESC, t.created_at DESC`,
    [OPENING_BALANCES_ACCOUNT_ID],
  );
  const transactionRows = toTransactionRows(rows);
  return {
    id: request.id,
    type: 'transactions',
    transactions: mapTransactions(transactionRows),
  };
}

export function handleCreateTransaction(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'createTransaction' }>,
): DatabaseResponse {
  const input: CreateTransactionInput = request.input;
  validateTransactionInput(db, input);
  const transactionId: string = insertTransaction(db, input);
  const created: TransactionSummary = readTransactionSummary(db, transactionId);
  return { id: request.id, type: 'transactionCreated', transaction: created };
}

export function handleUpdateTransaction(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'updateTransaction' }>,
): DatabaseResponse {
  const input: CreateTransactionInput & { id: string } = request.input;
  validateTransactionInput(db, input);

  db.transaction((): void => {
    db.exec({
      sql: 'DELETE FROM entries WHERE transaction_id = ?',
      bind: [input.id],
    });
    db.exec({ sql: 'DELETE FROM transactions WHERE id = ?', bind: [input.id] });
    const partyId: string | null = transactionPartyId(db, input);
    const entries = transactionEntries(db, input);
    if (!isBalanced(entries.map((entry) => entry.amountCents))) {
      throw new Error('Transaction entries are not balanced.');
    }
    insertTransactionRow(db, input.id, input, partyId);
    for (const entry of entries) insertEntry(db, input.id, entry);
  });

  const updated: TransactionSummary = readTransactionSummary(db, input.id);
  return { id: request.id, type: 'transactionUpdated', transaction: updated };
}
