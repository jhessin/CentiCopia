import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import type { Database } from '@sqlite.org/sqlite-wasm';

import schemaV1 from '../../database/schema.sql?raw';
import migration002 from '../../database/migration_002_parties.sql?raw';
import migration003 from '../../database/migration_003_categories.sql?raw';
import migration004 from '../../database/migration_004_party_address_cleanup.sql?raw';
import migration005 from '../../database/migration_005_category_defaults.sql?raw';
import { migrate } from '../../database/migrate';
import { isIsoDate } from '../core/dates';
import {
  DEFAULT_EXPENSE_CATEGORY_ID,
  DEFAULT_INCOME_CATEGORY_ID,
} from '../core/categories';
import {
  buildOpeningEntries,
  DEFAULT_BUDGET_ID,
  isBalanced,
} from '../core/ledger';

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
  UpdateCategoryNameInput,
} from './types';

import { mapAccount, isAccountRow } from './account.mapper';
import type { AccountRow } from './account.mapper';
import { normalizeAccountName } from '../core/accounts';
import { normalizeName } from '../core/names';
import { mapParty, isPartyRow } from './party.mapper';
import { mapCategory, isCategoryRow } from './category.mapper';

const ACCOUNT_SELECT: string = `
  SELECT
    a.id, a.name, a.type, a.subtype, a.opening_date,
    a.is_hidden, a.is_archived, a.created_at,
    COALESCE(SUM(e.amount_cents), 0) AS balance_cents
  FROM accounts a
  LEFT JOIN (
    SELECT en.account_id, en.amount_cents
    FROM entries en
    JOIN transactions t ON t.id = en.transaction_id
    WHERE t.status != 'void'
  ) e ON e.account_id = a.id
`;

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

async function initializeDatabase(): Promise<void> {
  const sqlite3 = await sqlite3InitModule();

  const pool = await sqlite3.installOpfsSAHPoolVfs({});

  const databasePath: string = '/centicopia.sqlite3';

  const db = new pool.OpfsSAHPoolDb(databasePath);

  try {
    migrate(db, [
      schemaV1,
      migration002,
      migration003,
      migration004,
      migration005,
    ]);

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
                  INSERT INTO transactions (id, occurred_on, memo)
                  VALUES ($id, $occurredOn, 'Opening balance')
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

            if (input.isArchived === true && existing.balance_cents !== 0) {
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
