/**
 * Name resolution and entry building for CSV imports. Input is one typed CSV
 * row plus the open database; output is the resolved account/party ids and
 * balanced entry drafts ready to insert. SQL and ledger rules stay here.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';
import {
  DEFAULT_EXPENSE_CATEGORY_ID,
  DEFAULT_INCOME_CATEGORY_ID,
} from '../core/categories';
import { isIsoDate } from '../core/dates';
import {
  buildCashflowEntries,
  buildTransferEntries,
  EXPENSES_ACCOUNT_ID,
  INCOME_ACCOUNT_ID,
  OPENING_BALANCES_ACCOUNT_ID,
  type EntryDraft,
} from '../core/ledger';
import { normalizeName } from '../core/names';
import type { CsvRow } from '../core/csv';
import { resolveParty, type ResolvedParty } from './partyAliases';
import type { CsvImportResult } from './types';

export type CsvImportCounters = CsvImportResult;

const SYSTEM_ACCOUNT_IDS: ReadonlySet<string> = new Set([
  INCOME_ACCOUNT_ID,
  EXPENSES_ACCOUNT_ID,
  OPENING_BALANCES_ACCOUNT_ID,
]);

/** Result of resolving an account name for import. */
export interface EnsuredAccount {
  id: string;
  created: boolean;
}

/** Reuse an active account by exact name, or create a plain asset account. */
export function ensureAccount(
  db: Database,
  requested: string,
  counters: CsvImportCounters,
): EnsuredAccount {
  const name: string = normalizeName('Account', requested);
  const existing: unknown = db.selectValue(
    'SELECT id FROM accounts WHERE lower(trim(name)) = lower(trim(?)) AND is_archived = 0',
    [name],
  );

  if (typeof existing === 'string') {
    if (SYSTEM_ACCOUNT_IDS.has(existing)) {
      throw new Error(`"${name}" is a reserved system account.`);
    }
    return { id: existing, created: false };
  }

  const id: string = crypto.randomUUID();
  db.exec({
    sql: `INSERT INTO accounts (id, name, type, subtype)
          VALUES (?, ?, 'asset', 'other')`,
    bind: [id, name],
  });
  counters.accountsCreated += 1;
  return { id, created: true };
}

/** Reuse a party by display name or alias, or add it. CSV imports only need the name. */
export function ensurePartyId(
  db: Database,
  requested: string,
  counters: CsvImportCounters,
): ResolvedParty {
  const found: ResolvedParty | null = resolveParty(db, requested);
  if (found !== null) return found;

  const name: string = normalizeName('Party', requested);
  const id: string = crypto.randomUUID();
  db.exec({
    sql: 'INSERT INTO parties (id, name) VALUES (?, ?)',
    bind: [id, name],
  });
  counters.partiesCreated += 1;
  return { partyId: id, matchedName: name };
}

/** Reuse a category by kind and exact name, or fall back to the default. */
export function ensureCategoryId(
  db: Database,
  kind: 'expense' | 'income',
  requested: string | null,
  counters: CsvImportCounters,
): string {
  const name: string = requested?.trim() ?? '';
  if (name.length === 0) {
    return kind === 'expense'
      ? DEFAULT_EXPENSE_CATEGORY_ID
      : DEFAULT_INCOME_CATEGORY_ID;
  }

  const normalized: string = normalizeName('Category', name);
  const existing: unknown = db.selectValue(
    `SELECT id FROM categories
     WHERE kind = ? AND lower(trim(name)) = lower(trim(?)) AND is_archived = 0`,
    [kind, normalized],
  );
  if (typeof existing === 'string') return existing;

  const id: string = crypto.randomUUID();
  db.exec({
    sql: 'INSERT INTO categories (id, name, kind) VALUES (?, ?, ?)',
    bind: [id, normalized, kind],
  });
  counters.categoriesCreated += 1;
  return id;
}

/** Validate one row and return the ledger entries it should create. */
export function rowEntries(
  db: Database,
  row: CsvRow,
  counters: CsvImportCounters,
): {
  partyId: string | null;
  partyName: string | null;
  entries: EntryDraft[];
  accountId: string;
  accountCreated: boolean;
} {
  if (!isIsoDate(row.date)) throw new Error('CSV rows need a valid date.');
  if (!Number.isSafeInteger(row.amountCents) || row.amountCents <= 0) {
    throw new Error('CSV rows need a positive whole-cent amount.');
  }
  if (row.direction !== -1 && row.direction !== 1) {
    throw new Error('CSV rows need a valid money direction.');
  }
  if (
    row.status !== 'planned' &&
    row.status !== 'pending' &&
    row.status !== 'posted'
  ) {
    throw new Error('CSV rows have an invalid status.');
  }

  const account = ensureAccount(db, row.accountName, counters);

  if (row.transferAccountName !== null) {
    const destinationId: string = ensureAccount(
      db,
      row.transferAccountName,
      counters,
    ).id;
    return {
      partyId: null,
      partyName: null,
      entries: buildTransferEntries(account.id, destinationId, row.amountCents),
      accountId: account.id,
      accountCreated: account.created,
    };
  }

  const kind: 'expense' | 'income' = row.direction < 0 ? 'expense' : 'income';
  const party: ResolvedParty = ensurePartyId(
    db,
    row.partyName ?? 'Unspecified',
    counters,
  );
  const categoryId: string = ensureCategoryId(
    db,
    kind,
    row.categoryName,
    counters,
  );

  return {
    partyId: party.partyId,
    partyName: party.matchedName,
    entries: buildCashflowEntries(
      kind,
      account.id,
      row.amountCents,
      categoryId,
    ),
    accountId: account.id,
    accountCreated: account.created,
  };
}
