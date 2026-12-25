/**
 * Export handler for the worker. Input: getExportData request plus an open DB.
 * Output: exportData response with the complete local dataset. Side effects:
 * none; this file only reads rows.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';
import type { DatabaseRequest, DatabaseResponse } from '../protocol';
import type { Account, Party, Category } from '../types';
import { ACCOUNT_SELECT } from '../queries';
import { mapAccount, isAccountRow } from '../account.mapper';
import { mapParty, isPartyRow } from '../party.mapper';
import { getAliasesByParty } from '../partyAliases';
import { mapCategory, isCategoryRow } from '../category.mapper';

/**
 * Read every table and return the versioned backup payload.
 * Inputs: open database and the typed request (for its correlation id).
 * Output: DatabaseResponse; throws on an unexpected row shape.
 */
export function handleGetExportData(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'getExportData' }>,
): DatabaseResponse {
  const accountRows: unknown[] = db.selectObjects(
    `${ACCOUNT_SELECT} GROUP BY a.id ORDER BY a.name`,
  );
  const accounts: Account[] = accountRows.map((row: unknown): Account => {
    if (!isAccountRow(row)) throw new Error('Unexpected account row shape.');
    return mapAccount(row);
  });

  const partyRows: unknown[] = db.selectObjects(`
    SELECT id, name, phone, email, address_line1, address_line2, city, state, zip, created_at
    FROM parties ORDER BY name
  `);
  const aliases: Map<string, string[]> = getAliasesByParty(db);
  const parties: Party[] = partyRows.map((row: unknown): Party => {
    if (!isPartyRow(row)) throw new Error('Unexpected party row shape.');
    return { ...mapParty(row), aliases: aliases.get(row.id) ?? [] };
  });

  const categoryRows: unknown[] = db.selectObjects(`
    SELECT id, name, kind, is_default FROM categories WHERE is_archived = 0 ORDER BY kind, name
  `);
  const categories: Category[] = categoryRows.map((row: unknown): Category => {
    if (!isCategoryRow(row)) throw new Error('Unexpected category row shape.');
    return mapCategory(row);
  });

  // Entries are read per transaction so the export keeps the ledger shape.
  const txRows = db.selectObjects(
    `SELECT id, occurred_on, status, memo, party_id FROM transactions ORDER BY occurred_on, created_at`,
  );
  const transactions = (txRows as Array<Record<string, unknown>>).map((t) => {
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
  });

  return {
    id: request.id,
    type: 'exportData',
    data: { formatVersion: 1, accounts, parties, categories, transactions },
  };
}
