/**
 * Database-level contract for CSV imports. Uses an in-memory SQLite database
 * with the real schema so duplicate handling and ledger balance are checked.
 */

import { describe, expect, it } from 'vitest';
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import schema from '../database/schema.sql?raw';
import { applyCsvImport } from '../src/db/csvImport';
import type { CsvRow } from '../src/core/csv';

async function openDatabase() {
  const sqlite3 = await sqlite3InitModule();
  const db = new sqlite3.oo1.DB(':memory:', 'ct');
  db.exec(schema);
  return db;
}

function row(overrides: Partial<CsvRow> = {}): CsvRow {
  return {
    date: '2026-01-02',
    accountName: 'Checking',
    transferAccountName: null,
    partyName: 'Store',
    categoryName: 'Food',
    amountCents: 1000,
    direction: -1,
    status: 'posted',
    memo: 'Lunch',
    balanceCents: null,
    ...overrides,
  };
}

describe('applyCsvImport', () => {
  it('imports expenses and transfers while reusing account names', async () => {
    const db = await openDatabase();
    db.exec({
      sql: `INSERT INTO accounts (id, name, type, subtype)
            VALUES ('test-checking', 'Checking', 'asset', 'checking')`,
    });

    const result = applyCsvImport(db, 'merge', [
      row(),
      row({
        date: '2026-01-03',
        accountName: 'Checking',
        transferAccountName: 'Savings',
        partyName: null,
        categoryName: null,
        memo: 'Move money',
      }),
    ]);

    expect(result).toEqual({
      imported: 2,
      skippedDuplicates: 0,
      accountsCreated: 1,
      partiesCreated: 1,
      categoriesCreated: 1,
    });
    expect(Number(db.selectValue('SELECT COUNT(*) FROM transactions'))).toBe(2);
    expect(
      Number(
        db.selectValue(
          "SELECT COUNT(*) FROM accounts WHERE lower(name) = 'checking'",
        ),
      ),
    ).toBe(1);
    const sum: number = Number(
      db.selectValue('SELECT COALESCE(SUM(amount_cents), 0) FROM entries'),
    );
    expect(sum).toBe(0);
    db.close();
  });

  it('skips possible duplicates and supports replace mode', async () => {
    const db = await openDatabase();
    const first = applyCsvImport(db, 'merge', [row()]);
    const second = applyCsvImport(db, 'merge', [row(), row()]);
    const replaced = applyCsvImport(db, 'replace', [row({ memo: 'Dinner' })]);

    expect(first.imported).toBe(1);
    expect(second).toMatchObject({ imported: 0, skippedDuplicates: 2 });
    expect(replaced).toMatchObject({ imported: 1, skippedDuplicates: 0 });
    expect(Number(db.selectValue('SELECT COUNT(*) FROM transactions'))).toBe(1);
    db.close();
  });

  it('uses a mapped Balance column to create an opening balance for a new account', async () => {
    const db = await openDatabase();

    // Newest-first rows like a bank export. Balances are account balances after
    // each transaction; the CSV history starts 1500 before actual opening.
    applyCsvImport(db, 'replace', [
      row({
        date: '2026-01-03',
        amountCents: 500,
        direction: -1,
        memo: 'Coffee',
        balanceCents: 12500,
      }),
      row({
        date: '2026-01-02',
        amountCents: 2000,
        direction: -1,
        memo: 'Gas',
        balanceCents: 13000,
      }),
    ]);

    // Net imported = -2500; anchor (newest 2026-01-03) balance = 12500.
    // Opening = 12500 - (-2500) = 15000. Final account balance = 12500.
    const opening = db.selectObject(
      `SELECT e.amount_cents AS cents
       FROM entries e
       JOIN transactions t ON t.id = e.transaction_id
       WHERE t.memo = 'Opening balance'
         AND e.account_id IN (SELECT id FROM accounts WHERE name = 'Checking')`,
    ) as { cents: number } | undefined;
    expect(opening?.cents).toBe(15000);

    const balance = Number(
      db.selectValue(
        `SELECT COALESCE(SUM(e.amount_cents), 0)
         FROM entries e JOIN accounts a ON a.id = e.account_id
         WHERE a.name = 'Checking'`,
      ),
    );
    expect(balance).toBe(12500);
    db.close();
  });

  it('does not create an opening balance when the calculated opening is zero', async () => {
    const db = await openDatabase();

    applyCsvImport(db, 'replace', [
      row({
        date: '2026-01-03',
        amountCents: 500,
        direction: -1,
        memo: 'Coffee',
        balanceCents: 9500,
      }),
      row({
        date: '2026-01-02',
        amountCents: 10000,
        direction: 1,
        memo: 'Pay',
        balanceCents: 10000,
      }),
    ]);

    const opening = db.selectObject(
      `SELECT e.amount_cents AS cents
       FROM entries e
       JOIN transactions t ON t.id = e.transaction_id
       WHERE t.memo = 'Opening balance'
         AND e.account_id IN (SELECT id FROM accounts WHERE name = 'Checking')`,
    ) as { cents: number } | undefined;
    expect(opening).toBeUndefined();

    const balance = Number(
      db.selectValue(
        `SELECT COALESCE(SUM(e.amount_cents), 0)
         FROM entries e JOIN accounts a ON a.id = e.account_id
         WHERE a.name = 'Checking'`,
      ),
    );
    expect(balance).toBe(9500);
    db.close();
  });
});
