/**
 * Backup-apply handler for the worker. Input: applyImport request with a
 * version-1 backup payload. Output: importApplied response. Side effects:
 * replaces user data inside one SQLite transaction; protected system rows stay.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';
import type { DatabaseRequest, DatabaseResponse } from '../protocol';

/** Ids that must survive a replace import because the schema depends on them. */
const PROTECTED_ACCOUNT_IDS = [
  '00000000-0000-4000-8000-000000000101',
  '00000000-0000-4000-8000-000000000102',
  '00000000-0000-4000-8000-000000000103',
];
const PROTECTED_CATEGORY_IDS = [
  '00000000-0000-4000-8000-000000000201',
  '00000000-0000-4000-8000-000000000202',
];

/**
 * Validate the backup shape, then replace user tables in one transaction.
 * Inputs: open database and typed applyImport request.
 * Output: importApplied response; throws before writing if validation fails.
 */
export function handleApplyImport(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'applyImport' }>,
): DatabaseResponse {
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
    throw new Error('This file does not look like a CentiCopia export.');
  }

  db.transaction(() => {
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
      // Older backups have no aliases array; restore whatever is present.
      const aliases: unknown = (p as { aliases?: unknown }).aliases;
      if (Array.isArray(aliases)) {
        for (const value of aliases) {
          if (typeof value !== 'string') continue;
          const name: string = value.trim();
          if (name.length === 0) continue;
          db.exec({
            sql: 'INSERT OR IGNORE INTO party_aliases (party_id, name) VALUES (?, ?)',
            bind: [p.id, name],
          });
        }
      }
    }
    // Protected accounts are restored by the initial schema, so skip them here.
    for (const a of d.accounts) {
      if (PROTECTED_ACCOUNT_IDS.includes(a.id)) continue;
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
    // Same reasoning for the two default categories.
    for (const c of d.categories) {
      if (PROTECTED_CATEGORY_IDS.includes(c.id)) continue;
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

  return { id: request.id, type: 'importApplied' };
}
