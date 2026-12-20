import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import type { Database } from '@sqlite.org/sqlite-wasm';

import schemaV1 from '../../database/schema.sql?raw';
import { isIsoDate } from '../core/dates';
import {
  DEFAULT_EXPENSE_CATEGORY_ID,
  DEFAULT_INCOME_CATEGORY_ID,
} from '../core/categories';
import {
  buildCashflowEntries,
  buildOpeningEntries,
  buildTransferEntries,
  DEFAULT_BUDGET_ID,
  isBalanced,
  OPENING_BALANCES_ACCOUNT_ID,
} from '../core/ledger';
import type { EntryDraft } from '../core/ledger';

import type { DatabaseRequest, DatabaseResponse } from './protocol';

import type {
  Account,
  AccountSubtype,
  AccountType,
  CreateAccountInput,
  Party,
  UpdateAccountInput,
  Category,
  CategoryKind,
  CreateCategoryInput,
  CreateTransactionInput,
  TransactionSummary,
  UpdateCategoryNameInput,
} from './types';

import { mapAccount, isAccountRow } from './account.mapper';
import type { AccountRow } from './account.mapper';
import { normalizeAccountName } from '../core/accounts';
import { normalizeName } from '../core/names';
import { mapParty, isPartyRow } from './party.mapper';
import { mapCategory, isCategoryRow } from './category.mapper';
import { mapTransactions, isTransactionRow } from './transaction.mapper';
import type { TransactionRow } from './transaction.mapper';
import { applyCsvImport } from './csvImport';

const ACCOUNT_SELECT: string = `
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

const TRANSACTION_SELECT: string = `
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

function toTransactionRows(rows: readonly unknown[]): TransactionRow[] {
  return rows.map((row: unknown): TransactionRow => {
    if (!isTransactionRow(row)) {
      throw new Error('Unexpected transaction row shape.');
    }

    return row;
  });
}

function getAccountType(subtype: AccountSubtype): AccountType {
  switch (subtype) {
    case 'credit_card':
    case 'loan':
      return 'liability';

    default:
      return 'asset';
  }
}

function setCategoryDefault(
  db: Database,
  categoryId: string,
  kind: CategoryKind,
): void {
  db.transaction((): void => {
    db.exec({
      sql: 'UPDATE categories SET is_default = 0 WHERE kind = ?',
      bind: [kind],
    });
    db.exec({
      sql: 'UPDATE categories SET is_default = 1 WHERE id = ?',
      bind: [categoryId],
    });
  });
}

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

function partyIdByName(db: Database, requested: string): string {
  const name: string = normalizeName('Party', requested);
  const existing: unknown = db.selectValue(
    'SELECT id FROM parties WHERE lower(trim(name)) = lower(trim(?))',
    [name],
  );
  if (typeof existing === 'string') return existing;

  const created: unknown = db.selectValue(
    'INSERT INTO parties (id, name) VALUES (?, ?) RETURNING id',
    [crypto.randomUUID(), name],
  );
  if (typeof created !== 'string') throw new Error('Party creation failed.');

  return created;
}

function transactionPartyId(
  db: Database,
  input: CreateTransactionInput,
): string | null {
  return input.kind === 'transfer' ? null : partyIdByName(db, input.partyName);
}

function transactionEntries(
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

function validateTransactionInput(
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

function insertTransactionRow(
  db: Database,
  transactionId: string,
  input: CreateTransactionInput,
  partyId: string | null,
): void {
  db.exec({
    sql: `INSERT INTO transactions (id, occurred_on, status, memo, party_id)
          VALUES (?, ?, ?, ?, ?)`,
    bind: [
      transactionId,
      input.occurredOn,
      input.status,
      input.memo ?? null,
      partyId,
    ],
  });
}

function insertEntry(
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

function isSchemaValid(db: Database): boolean {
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

function insertTransaction(
  db: Database,
  input: CreateTransactionInput,
): string {
  const transactionId: string = crypto.randomUUID();

  db.transaction((): void => {
    const partyId: string | null = transactionPartyId(db, input);
    const entries: EntryDraft[] = transactionEntries(db, input);

    if (!isBalanced(entries.map((entry) => entry.amountCents))) {
      throw new Error('Transaction entries are not balanced.');
    }

    insertTransactionRow(db, transactionId, input, partyId);
    for (const entry of entries) {
      insertEntry(db, transactionId, entry);
    }
  });

  return transactionId;
}

function readTransactionSummary(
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
    throw new Error('Could not read the new transaction.');
  }

  return created;
}

async function initializeDatabase(): Promise<void> {
  const sqlite3 = await sqlite3InitModule();

  const pool = await sqlite3.installOpfsSAHPoolVfs({});

  const databasePath: string = '/centicopia.sqlite3';

  let db = new pool.OpfsSAHPoolDb(databasePath);

  try {
    const valid = isSchemaValid(db);
    if (!valid) {
      db.close();
      try {
        (pool as any).removeVfsFile?.(databasePath);
      } catch {
        // ignore if not supported
      }
      db = new pool.OpfsSAHPoolDb(databasePath);
      db.exec(schemaV1);
      db.exec('PRAGMA user_version = 8');
    }

    const schemaVersion: number = Number(db.selectValue('PRAGMA user_version'));

    // Register requests only after the database is ready.
    self.onmessage = (event: MessageEvent<DatabaseRequest>): void => {
      const request = event.data;

      try {
        switch (request.type) {
          case 'getAccounts': {
            const rows: unknown[] = db.selectObjects(`
            ${ACCOUNT_SELECT}
            GROUP BY a.id
            ORDER BY a.name
            `);

            const accounts: Account[] = rows.map((row: unknown): Account => {
              if (!isAccountRow(row)) {
                throw new Error('Unexpected account row shape.');
              }

              return mapAccount(row);
            });

            const response: DatabaseResponse = {
              id: request.id,
              type: 'accounts',
              accounts,
            };

            self.postMessage(response);
            break;
          }

          case 'getParties': {
            const rows: unknown[] = db.selectObjects(`
              SELECT id, name, phone, email,
                address_line1, address_line2, city, state, zip, created_at
              FROM parties
              ORDER BY name
            `);

            const parties = rows.map((row: unknown): Party => {
              if (!isPartyRow(row))
                throw new Error('Unexpected party row shape.');
              return mapParty(row);
            });

            const response: DatabaseResponse = {
              id: request.id,
              type: 'parties',
              parties,
            };

            self.postMessage(response);
            break;
          }

          case 'getCategories': {
            const rows: unknown[] = db.selectObjects(`
              SELECT id, name, kind, is_default
              FROM categories
              WHERE is_archived = 0
              ORDER BY kind, name
            `);

            const categories = rows.map((row: unknown): Category => {
              if (!isCategoryRow(row))
                throw new Error('Unexpected category row shape.');
              return mapCategory(row);
            });

            self.postMessage({
              id: request.id,
              type: 'categories',
              categories,
            } satisfies DatabaseResponse);
            break;
          }

          case 'getExportData': {
            const accountRows: unknown[] = db.selectObjects(
              `${ACCOUNT_SELECT} GROUP BY a.id ORDER BY a.name`,
            );
            const accounts: Account[] = accountRows.map(
              (row: unknown): Account => {
                if (!isAccountRow(row))
                  throw new Error('Unexpected account row shape.');
                return mapAccount(row);
              },
            );

            const partyRows: unknown[] = db.selectObjects(`
              SELECT id, name, phone, email, address_line1, address_line2, city, state, zip, created_at
              FROM parties
              ORDER BY name
            `);
            const parties: Party[] = partyRows.map((row: unknown): Party => {
              if (!isPartyRow(row))
                throw new Error('Unexpected party row shape.');
              return mapParty(row);
            });

            const categoryRows: unknown[] = db.selectObjects(`
              SELECT id, name, kind, is_default
              FROM categories
              WHERE is_archived = 0
              ORDER BY kind, name
            `);
            const categories: Category[] = categoryRows.map(
              (row: unknown): Category => {
                if (!isCategoryRow(row))
                  throw new Error('Unexpected category row shape.');
                return mapCategory(row);
              },
            );

            const txRows = db.selectObjects(
              `SELECT id, occurred_on, status, memo, party_id FROM transactions ORDER BY occurred_on, created_at`,
            );
            const transactions = (txRows as Array<Record<string, unknown>>).map(
              (t) => {
                const txId = String(t.id);
                const entryRows = db.selectObjects(
                  `SELECT account_id, amount_cents, category_id, budget_id FROM entries WHERE transaction_id = ? ORDER BY id`,
                  [txId],
                ) as Array<Record<string, unknown>>;
                return {
                  id: txId,
                  occurredOn: String(t.occurred_on),
                  status: t.status as 'planned' | 'pending' | 'posted',
                  memo: (t.memo as string | null) ?? null,
                  partyId: (t.party_id as string | null) ?? null,
                  entries: entryRows.map((e) => ({
                    accountId: String(e.account_id),
                    amountCents: Number(e.amount_cents),
                    categoryId: (e.category_id as string | null) ?? null,
                    budgetId: String(e.budget_id),
                  })),
                };
              },
            );

            self.postMessage({
              id: request.id,
              type: 'exportData',
              data: {
                formatVersion: 1,
                accounts,
                parties,
                categories,
                transactions,
              },
            } satisfies DatabaseResponse);
            break;
          }

          case 'getTransactions': {
            const rows: unknown[] = db.selectObjects(
              `${TRANSACTION_SELECT} ORDER BY t.occurred_on DESC, t.created_at DESC`,
              [OPENING_BALANCES_ACCOUNT_ID],
            );
            const transactionRows: TransactionRow[] = toTransactionRows(rows);
            self.postMessage({
              id: request.id,
              type: 'transactions',
              transactions: mapTransactions(transactionRows),
            } satisfies DatabaseResponse);
            break;
          }

          case 'applyImport': {
            const importData = request.data;
            if (importData.formatVersion !== 1) {
              throw new Error('This backup file version is not supported.');
            }
            const d = importData;
            if (
              !Array.isArray(d.parties) ||
              !Array.isArray(d.accounts) ||
              !Array.isArray(d.categories) ||
              !Array.isArray(d.transactions)
            ) {
              throw new Error(
                'This file does not look like a CentiCopia export.',
              );
            }
            db.transaction(() => {
              db.exec('DELETE FROM entries');
              db.exec('DELETE FROM transactions');
              db.exec('DELETE FROM budget_allocations');
              db.exec('DELETE FROM goals');
              db.exec('DELETE FROM parties');
              db.exec(
                "DELETE FROM categories WHERE id NOT IN ('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000202')",
              );
              db.exec(
                "DELETE FROM accounts WHERE id NOT IN ('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000103')",
              );
              for (const p of d.parties) {
                db.exec({
                  sql: `INSERT INTO parties (id, name, phone, email, address_line1, address_line2, city, state, zip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                  bind: [
                    p.id,
                    p.name,
                    p.phone,
                    p.email,
                    p.addressLine1,
                    p.addressLine2,
                    p.city,
                    p.state,
                    p.zip,
                    p.createdAt,
                  ],
                });
              }
              for (const a of d.accounts) {
                if (
                  a.id === '00000000-0000-4000-8000-000000000101' ||
                  a.id === '00000000-0000-4000-8000-000000000102' ||
                  a.id === '00000000-0000-4000-8000-000000000103'
                )
                  continue;
                db.exec({
                  sql: `INSERT INTO accounts (id, name, type, subtype, opening_date, is_hidden, is_archived, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                  bind: [
                    a.id,
                    a.name,
                    a.type,
                    a.subtype,
                    a.openingDate,
                    a.isHidden ? 1 : 0,
                    a.isArchived ? 1 : 0,
                    a.createdAt,
                  ],
                });
              }
              for (const c of d.categories) {
                if (
                  c.id === '00000000-0000-4000-8000-000000000201' ||
                  c.id === '00000000-0000-4000-8000-000000000202'
                )
                  continue;
                db.exec({
                  sql: `INSERT INTO categories (id, name, kind, is_default) VALUES (?, ?, ?, ?)`,
                  bind: [c.id, c.name, c.kind, c.isDefault ? 1 : 0],
                });
              }
              for (const t of d.transactions) {
                db.exec({
                  sql: `INSERT INTO transactions (id, occurred_on, status, memo, party_id) VALUES (?, ?, ?, ?, ?)`,
                  bind: [t.id, t.occurredOn, t.status, t.memo, t.partyId],
                });
                for (const e of t.entries) {
                  db.exec({
                    sql: `INSERT INTO entries (id, transaction_id, account_id, amount_cents, budget_id, category_id) VALUES (?, ?, ?, ?, ?, ?)`,
                    bind: [
                      crypto.randomUUID(),
                      t.id,
                      e.accountId,
                      e.amountCents,
                      e.budgetId,
                      e.categoryId,
                    ],
                  });
                }
              }
            });
            self.postMessage({
              id: request.id,
              type: 'importApplied',
            } satisfies DatabaseResponse);
            break;
          }

          case 'createTransaction': {
            const input: CreateTransactionInput = request.input;
            validateTransactionInput(db, input);

            const transactionId: string = insertTransaction(db, input);
            const created: TransactionSummary = readTransactionSummary(
              db,
              transactionId,
            );

            self.postMessage({
              id: request.id,
              type: 'transactionCreated',
              transaction: created,
            } satisfies DatabaseResponse);
            break;
          }

          case 'updateTransaction': {
            const input: CreateTransactionInput & { id: string } =
              request.input;
            validateTransactionInput(db, input);
            db.transaction((): void => {
              db.exec({
                sql: 'DELETE FROM entries WHERE transaction_id = ?',
                bind: [input.id],
              });
              db.exec({
                sql: 'DELETE FROM transactions WHERE id = ?',
                bind: [input.id],
              });
              const partyId: string | null = transactionPartyId(db, input);
              const entries: EntryDraft[] = transactionEntries(db, input);
              if (!isBalanced(entries.map((entry) => entry.amountCents))) {
                throw new Error('Transaction entries are not balanced.');
              }
              insertTransactionRow(db, input.id, input, partyId);
              for (const entry of entries) {
                insertEntry(db, input.id, entry);
              }
            });
            const updated: TransactionSummary = readTransactionSummary(
              db,
              input.id,
            );
            self.postMessage({
              id: request.id,
              type: 'transactionUpdated',
              transaction: updated,
            } satisfies DatabaseResponse);
            break;
          }

          case 'importCsv': {
            const result = applyCsvImport(db, request.mode, request.rows);
            self.postMessage({
              id: request.id,
              type: 'csvImportResult',
              result,
            } satisfies DatabaseResponse);
            break;
          }

          case 'createAccount': {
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
              throw new Error(
                'Opening balance must be a whole number of cents.',
              );
            }

            if (openingDate !== null && !isIsoDate(openingDate)) {
              throw new Error('Opening date must be a valid date.');
            }

            if (openingBalanceCents !== 0 && openingDate === null) {
              throw new Error(
                'An opening date is required with an opening balance.',
              );
            }

            db.transaction((): void => {
              db.exec({
                sql: `
                  INSERT INTO accounts (id, name, type, subtype, opening_date)
                  VALUES ($id, $name, $type, $subtype, $openingDate)
                `,
                bind: {
                  $id: id,
                  $name: name,
                  $type: type,
                  $subtype: input.subtype,
                  $openingDate: openingDate,
                },
              });

              const entries = buildOpeningEntries(
                id,
                type,
                openingBalanceCents,
              );

              if (entries.length === 0) return;

              if (!isBalanced(entries.map((entry) => entry.amountCents))) {
                throw new Error('Opening entries are not balanced.');
              }

              const transactionId: string = crypto.randomUUID();

              db.exec({
                sql: `
                  INSERT INTO transactions (id, occurred_on, memo, status)
                  VALUES ($id, $occurredOn, 'Opening balance', 'posted')
                `,
                bind: { $id: transactionId, $occurredOn: openingDate },
              });

              for (const entry of entries) {
                db.exec({
                  sql: `
                    INSERT INTO entries
                      (id, transaction_id, account_id, amount_cents, budget_id)
                    VALUES ($id, $transactionId, $accountId, $amount, $budgetId)
                  `,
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
              `${ACCOUNT_SELECT} WHERE a.id = ? GROUP BY a.id`,
              [id],
            );

            if (!isAccountRow(row)) {
              throw new Error('Account creation failed.');
            }

            const response: DatabaseResponse = {
              id: request.id,
              type: 'accountCreated',
              account: mapAccount(row),
            };

            self.postMessage(response);
            break;
          }

          case 'createCategory': {
            const name: string = normalizeName('Category', request.input.name);
            const kind: CategoryKind = request.input.kind;

            const row: unknown = db.selectObject(
              'INSERT INTO categories (id, name, kind) VALUES (?, ?, ?) RETURNING id, name, kind, is_default',
              [crypto.randomUUID(), name, kind],
            );
            if (!isCategoryRow(row))
              throw new Error('Category creation failed.');

            self.postMessage({
              id: request.id,
              type: 'categoryCreated',
              category: mapCategory(row),
            } satisfies DatabaseResponse);
            break;
          }

          case 'createParty': {
            const name: string = normalizeName('Party', request.input.name);
            const phone: string | null = request.input.phone?.trim() || null;
            const email: string | null = request.input.email?.trim() || null;
            const addressLine1: string | null =
              request.input.addressLine1?.trim() || null;
            const addressLine2: string | null =
              request.input.addressLine2?.trim() || null;
            const city: string | null = request.input.city?.trim() || null;
            const state: string | null = request.input.state?.trim() || null;
            const zip: string | null = request.input.zip?.trim() || null;

            const row: unknown = db.selectObject(
              'INSERT INTO parties (id, name, phone, email, address_line1, address_line2, city, state, zip) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id, name, phone, email, address_line1, address_line2, city, state, zip, created_at',
              [
                crypto.randomUUID(),
                name,
                phone,
                email,
                addressLine1,
                addressLine2,
                city,
                state,
                zip,
              ],
            );
            if (!isPartyRow(row)) throw new Error('Party creation failed.');

            self.postMessage({
              id: request.id,
              type: 'partyCreated',
              party: mapParty(row),
            } satisfies DatabaseResponse);
            break;
          }

          case 'setDefaultCategory': {
            const row: unknown = db.selectObject(
              'SELECT id, name, kind, is_default FROM categories WHERE id = ?',
              [request.categoryId],
            );
            if (!isCategoryRow(row)) throw new Error('Category not found.');

            setCategoryDefault(db, request.categoryId, row.kind);

            self.postMessage({
              id: request.id,
              type: 'defaultCategoryChanged',
            } satisfies DatabaseResponse);
            break;
          }

          case 'updateCategoryName': {
            const name: string = normalizeName('Category', request.input.name);
            const row: unknown = db.selectObject(
              'UPDATE categories SET name = ? WHERE id = ? RETURNING id, name, kind, is_default',
              [name, request.categoryId],
            );
            if (!isCategoryRow(row)) throw new Error('Category update failed.');

            self.postMessage({
              id: request.id,
              type: 'categoryUpdated',
              category: mapCategory(row),
            } satisfies DatabaseResponse);
            break;
          }

          case 'removeCategory': {
            const row: unknown = db.selectObject(
              'SELECT id, name, kind, is_default FROM categories WHERE id = ?',
              [request.categoryId],
            );
            if (!isCategoryRow(row)) throw new Error('Category not found.');

            if (row.is_default === 1) {
              throw new Error('The default category cannot be removed.');
            }

            db.exec({
              sql: 'DELETE FROM categories WHERE id = ?',
              bind: [request.categoryId],
            });

            self.postMessage({
              id: request.id,
              type: 'categoryRemoved',
            } satisfies DatabaseResponse);
            break;
          }

          case 'removeParty': {
            db.exec({
              sql: 'DELETE FROM parties WHERE id = ?',
              bind: [request.partyId],
            });

            self.postMessage({
              id: request.id,
              type: 'partyRemoved',
            } satisfies DatabaseResponse);
            break;
          }

          case 'updateParty': {
            const name: string = normalizeName('Party', request.input.name);
            const phone: string | null = request.input.phone?.trim() || null;
            const email: string | null = request.input.email?.trim() || null;
            const addressLine1: string | null =
              request.input.addressLine1?.trim() || null;
            const addressLine2: string | null =
              request.input.addressLine2?.trim() || null;
            const city: string | null = request.input.city?.trim() || null;
            const state: string | null = request.input.state?.trim() || null;
            const zip: string | null = request.input.zip?.trim() || null;

            const row: unknown = db.selectObject(
              'UPDATE parties SET name = ?, phone = ?, email = ?, address_line1 = ?, address_line2 = ?, city = ?, state = ?, zip = ? WHERE id = ? RETURNING id, name, phone, email, address_line1, address_line2, city, state, zip, created_at',
              [
                name,
                phone,
                email,
                addressLine1,
                addressLine2,
                city,
                state,
                zip,
                request.partyId,
              ],
            );
            if (!isPartyRow(row)) throw new Error('Party update failed.');

            self.postMessage({
              id: request.id,
              type: 'partyUpdated',
              party: mapParty(row),
            } satisfies DatabaseResponse);
            break;
          }

          case 'resetData': {
            db.transaction((): void => {
              db.exec('DELETE FROM entries');
              db.exec('DELETE FROM transactions');
              db.exec('DELETE FROM budget_allocations');
              db.exec('DELETE FROM goals');
              db.exec('DELETE FROM categories');
              db.exec({
                sql: 'INSERT INTO categories (id, name, kind, is_default) VALUES (?, ?, ?, 1), (?, ?, ?, 1)',
                bind: [
                  DEFAULT_EXPENSE_CATEGORY_ID,
                  'Uncategorized',
                  'expense',
                  DEFAULT_INCOME_CATEGORY_ID,
                  'Uncategorized',
                  'income',
                ],
              });
              db.exec(
                "DELETE FROM accounts WHERE type IN ('asset', 'liability')",
              );
            });

            const response: DatabaseResponse = {
              id: request.id,
              type: 'resetCompleted',
            };

            self.postMessage(response);
            break;
          }

          case 'updateAccount': {
            const input: UpdateAccountInput = request.input;

            if (
              input.name === undefined &&
              input.isHidden === undefined &&
              input.isArchived === undefined
            ) {
              throw new Error('Nothing to update.');
            }

            const name: string | undefined =
              input.name === undefined
                ? undefined
                : normalizeAccountName(input.name);

            const existing: unknown = db.selectObject(
              `${ACCOUNT_SELECT}
                    WHERE a.id = ? AND a.type IN ('asset', 'liability')
                    GROUP BY a.id`,
              [input.id],
            );

            if (!isAccountRow(existing)) {
              throw new Error('Account not found.');
            }

            if (
              input.isArchived === true &&
              existing.projected_balance_cents !== 0
            ) {
              throw new Error(
                'Only accounts with a zero balance can be archived.',
              );
            }

            db.transaction((): void => {
              if (name !== undefined) {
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
            });

            const updated: unknown = db.selectObject(
              `${ACCOUNT_SELECT} WHERE a.id = ? GROUP BY a.id`,
              [input.id],
            );

            if (!isAccountRow(updated)) {
              throw new Error('Account update failed.');
            }

            const response: DatabaseResponse = {
              id: request.id,
              type: 'accountUpdated',
              account: mapAccount(updated),
            };

            self.postMessage(response);
            break;
          }
        }
      } catch (error: unknown) {
        const response: DatabaseResponse = {
          id: request.id,
          type: 'error',
          message: error instanceof Error ? error.message : String(error),
        };
        self.postMessage(response);
      }
    };

    const ready: DatabaseResponse = {
      type: 'ready',
      sqliteVersion: sqlite3.version.libVersion,
      schemaVersion,
    };

    self.postMessage(ready);

    // Keep the database open for future requests.
  } catch (error) {
    db.close();
    throw error;
  }
}

void initializeDatabase().catch((error: unknown): void => {
  const response: DatabaseResponse = {
    type: 'fatal',
    message: error instanceof Error ? error.message : String(error),
  };

  self.postMessage(response);
});
