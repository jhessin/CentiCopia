/**
 * Account handlers for the worker. Inputs: account request payloads.
 * Output: DatabaseResponse messages. Side effects: reads/writes accounts
 * and opening-balance transactions in SQLite.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';
import { isIsoDate } from '../../core/dates';
import {
  buildOpeningEntries,
  isBalanced,
  DEFAULT_BUDGET_ID,
} from '../../core/ledger';
import { normalizeAccountName } from '../../core/accounts';
import type { DatabaseRequest, DatabaseResponse } from '../protocol';
import type {
  Account,
  AccountSubtype,
  AccountType,
  CreateAccountInput,
  UpdateAccountInput,
} from '../types';
import { mapAccount, isAccountRow } from '../account.mapper';
import { ACCOUNT_SELECT } from '../queries';

function getAccountType(subtype: AccountSubtype): AccountType {
  switch (subtype) {
    case 'credit_card':
    case 'loan':
      return 'liability';
    default:
      return 'asset';
  }
}

export function handleGetAccounts(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'getAccounts' }>,
): DatabaseResponse {
  const rows: unknown[] = db.selectObjects(`
    ${ACCOUNT_SELECT}
    GROUP BY a.id
    ORDER BY a.name
  `);

  const accounts: Account[] = rows.map((row: unknown): Account => {
    if (!isAccountRow(row)) throw new Error('Unexpected account row shape.');
    return mapAccount(row);
  });

  return { id: request.id, type: 'accounts', accounts };
}

export function handleCreateAccount(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'createAccount' }>,
): DatabaseResponse {
  const input: CreateAccountInput = request.input;
  const name = normalizeAccountName(input.name);

  if (name.length === 0 || name.length > 100) {
    throw new Error('Account name must be 1-100 characters.');
  }

  const allowedSubtypes: AccountSubtype[] = [
    'checking',
    'savings',
    'cash',
    'gift_card',
    'credit_card',
    'loan',
    'other',
  ];
  if (!allowedSubtypes.includes(input.subtype)) {
    throw new Error('Invalid account subtype.');
  }

  const id = crypto.randomUUID();
  const type = getAccountType(input.subtype);
  const openingBalanceCents: number = input.openingBalanceCents;
  const openingDate: string | null = input.openingDate;

  if (!Number.isSafeInteger(openingBalanceCents)) {
    throw new Error('Opening balance must be a whole number of cents.');
  }
  if (openingDate !== null && !isIsoDate(openingDate)) {
    throw new Error('Opening date must be a valid date.');
  }
  if (openingBalanceCents !== 0 && openingDate === null) {
    throw new Error('An opening date is required with an opening balance.');
  }

  db.transaction((): void => {
    db.exec({
      sql: `INSERT INTO accounts (id, name, type, subtype, opening_date)
            VALUES ($id, $name, $type, $subtype, $openingDate)`,
      bind: {
        $id: id,
        $name: name,
        $type: type,
        $subtype: input.subtype,
        $openingDate: openingDate,
      },
    });

    const entries = buildOpeningEntries(id, type, openingBalanceCents);
    if (entries.length === 0) return;
    if (!isBalanced(entries.map((entry) => entry.amountCents))) {
      throw new Error('Opening entries are not balanced.');
    }

    const transactionId: string = crypto.randomUUID();
    db.exec({
      sql: `INSERT INTO transactions (id, occurred_on, memo, status)
            VALUES ($id, $occurredOn, 'Opening balance', 'posted')`,
      bind: { $id: transactionId, $occurredOn: openingDate },
    });

    for (const entry of entries) {
      db.exec({
        sql: `INSERT INTO entries (id, transaction_id, account_id, amount_cents, budget_id)
              VALUES ($id, $transactionId, $accountId, $amount, $budgetId)`,
        bind: {
          $id: crypto.randomUUID(),
          $transactionId: transactionId,
          $accountId: entry.accountId,
          $amount: entry.amountCents,
          $budgetId: DEFAULT_BUDGET_ID,
        },
      });
    }
  });

  const row: unknown = db.selectObject(
    `${ACCOUNT_SELECT} WHERE a.id = $id GROUP BY a.id`,
    { $id: id },
  );
  if (!isAccountRow(row)) throw new Error('Account creation failed.');
  return { id: request.id, type: 'accountCreated', account: mapAccount(row) };
}

export function handleUpdateAccount(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'updateAccount' }>,
): DatabaseResponse {
  const input: UpdateAccountInput = request.input;

  const exists: unknown = db.selectObject(
    'SELECT id FROM accounts WHERE id = $id',
    { $id: input.id },
  );
  if (exists === undefined) throw new Error('Account not found.');

  if (input.name !== undefined) {
    const name = normalizeAccountName(input.name);
    if (name.length === 0 || name.length > 100)
      throw new Error('Account name must be 1-100 characters.');
    db.exec({
      sql: 'UPDATE accounts SET name = $name WHERE id = $id',
      bind: { $name: name, $id: input.id },
    });
  }
  if (input.isHidden !== undefined) {
    db.exec({
      sql: 'UPDATE accounts SET is_hidden = $value WHERE id = $id',
      bind: { $value: input.isHidden ? 1 : 0, $id: input.id },
    });
  }
  if (input.isArchived !== undefined) {
    db.exec({
      sql: 'UPDATE accounts SET is_archived = $value WHERE id = $id',
      bind: { $value: input.isArchived ? 1 : 0, $id: input.id },
    });
  }

  const row: unknown = db.selectObject(
    `${ACCOUNT_SELECT} WHERE a.id = $id GROUP BY a.id`,
    { $id: input.id },
  );
  if (!isAccountRow(row)) throw new Error('Account update failed.');
  return { id: request.id, type: 'accountUpdated', account: mapAccount(row) };
}
