/**
 * Transaction building and validation helpers for the worker.
 * Inputs: an open Database and CreateTransactionInput values. Output: a
 * saved transaction id and its balanced entry rows. Depends on core/ledger
 * for balance rules and on core/names for name normalization.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';
import { isIsoDate } from '../core/dates';
import {
  buildCashflowEntries,
  buildTransferEntries,
  DEFAULT_BUDGET_ID,
  isBalanced,
} from '../core/ledger';
import type { EntryDraft } from '../core/ledger';
import { normalizeName } from '../core/names';
import { resolveParty, type ResolvedParty } from './partyAliases';
import type { CreateTransactionInput } from './types';

function categoryIdByName(
  db: Database,
  kind: 'expense' | 'income',
  requested: string,
): string {
  const name: string = normalizeName('Category', requested);
  const existing: unknown = db.selectValue(
    'SELECT id FROM categories WHERE kind = ? AND lower(trim(name)) = lower(trim(?))',
    [kind, name],
  );
  if (typeof existing === 'string') return existing;

  const created: unknown = db.selectValue(
    'INSERT INTO categories (id, name, kind) VALUES (?, ?, ?) RETURNING id',
    [crypto.randomUUID(), name, kind],
  );
  if (typeof created !== 'string') {
    throw new Error('Category creation failed.');
  }

  return created;
}

function resolveCategoryId(
  db: Database,
  kind: 'expense' | 'income',
  requested: string | undefined,
): string {
  const name: string = requested?.trim() ?? '';
  if (name.length > 0) return categoryIdByName(db, kind, name);

  const fallback: unknown = db.selectValue(
    'SELECT id FROM categories WHERE kind = ? AND is_default = 1',
    [kind],
  );
  if (typeof fallback !== 'string') {
    throw new Error('No default category is set.');
  }

  return fallback;
}

function partyByName(db: Database, requested: string): ResolvedParty {
  const found: ResolvedParty | null = resolveParty(db, requested);
  if (found !== null) return found;

  const name: string = normalizeName('Party', requested);
  const created: unknown = db.selectValue(
    'INSERT INTO parties (id, name) VALUES (?, ?) RETURNING id',
    [crypto.randomUUID(), name],
  );
  if (typeof created !== 'string') throw new Error('Party creation failed.');

  return { partyId: created, matchedName: name };
}

/** Resolve the transaction's party or return null for transfers. */
export function transactionParty(
  db: Database,
  input: CreateTransactionInput,
): ResolvedParty | null {
  return input.kind === 'transfer' ? null : partyByName(db, input.partyName);
}

export function transactionEntries(
  db: Database,
  input: CreateTransactionInput,
): EntryDraft[] {
  if (input.kind === 'transfer') {
    return buildTransferEntries(
      input.accountId,
      input.transferAccountId,
      input.amountCents,
    );
  }

  return buildCashflowEntries(
    input.kind,
    input.accountId,
    input.amountCents,
    resolveCategoryId(db, input.kind, input.categoryName),
  );
}

function requireAccount(db: Database, accountId: string): void {
  const id: unknown = db.selectValue(
    'SELECT id FROM accounts WHERE id = ? AND is_archived = 0',
    [accountId],
  );

  if (typeof id !== 'string') {
    throw new Error('Choose an existing account.');
  }
}

export function validateTransactionInput(
  db: Database,
  input: CreateTransactionInput,
): void {
  if (!isIsoDate(input.occurredOn)) {
    throw new Error('Transaction date must be a valid date.');
  }

  requireAccount(db, input.accountId);

  if (input.kind === 'transfer') {
    requireAccount(db, input.transferAccountId);
  }
}

export function insertTransactionRow(
  db: Database,
  transactionId: string,
  input: CreateTransactionInput,
  party: ResolvedParty | null,
): void {
  db.exec({
    sql: `INSERT INTO transactions (id, occurred_on, status, memo, party_id, party_name)
          VALUES (?, ?, ?, ?, ?, ?)`,
    bind: [
      transactionId,
      input.occurredOn,
      input.status,
      input.memo ?? null,
      party?.partyId ?? null,
      party?.matchedName ?? null,
    ],
  });
}

export function insertEntry(
  db: Database,
  transactionId: string,
  entry: EntryDraft,
): void {
  db.exec({
    sql: `INSERT INTO entries (id, transaction_id, account_id, amount_cents, budget_id, category_id)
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

export function insertTransaction(
  db: Database,
  input: CreateTransactionInput,
): string {
  const transactionId: string = crypto.randomUUID();

  db.transaction((): void => {
    const party: ResolvedParty | null = transactionParty(db, input);
    const entries: EntryDraft[] = transactionEntries(db, input);

    if (!isBalanced(entries.map((entry) => entry.amountCents))) {
      throw new Error('Transaction entries are not balanced.');
    }

    insertTransactionRow(db, transactionId, input, party);
    for (const entry of entries) {
      insertEntry(db, transactionId, entry);
    }
  });

  return transactionId;
}
