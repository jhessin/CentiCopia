/**
 * Database contract for opening balances derived from a mapped Balance column.
 * Uses in-memory SQLite with the real schema to verify ledger totals.
 */

import { describe, expect, it } from 'vitest';
import sqlite3InitModule, { type Database } from '@sqlite.org/sqlite-wasm';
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
    categoryName: null,
    amountCents: 1000,
    direction: -1,
    status: 'posted',
    memo: 'Lunch',
    balanceCents: null,
    ...overrides,
  };
}

function openingFor(
  db: Database,
  accountName: string,
): { cents: number; date: string } | undefined {
  return db.selectObject(
    `SELECT e.amount_cents AS cents, t.occurred_on AS date
     FROM entries e
     JOIN transactions t ON t.id = e.transaction_id
     WHERE t.memo = 'Opening balance'
       AND e.account_id IN (SELECT id FROM accounts WHERE name = ?)`,
    [accountName],
  ) as { cents: number; date: string } | undefined;
}

function balanceFor(db: Database, accountName: string): number {
  return Number(
    db.selectValue(
      `SELECT COALESCE(SUM(e.amount_cents), 0)
       FROM entries e JOIN accounts a ON a.id = e.account_id
       WHERE a.name = ?`,
      [accountName],
    ),
  );
}

describe('opening balance from CSV Balance column', () => {
  it('works for an oldest-first export and dates the opening at the first row', async () => {
    const db = await openDatabase();

    applyCsvImport(db, 'replace', [
      row({
        date: '2026-01-02',
        amountCents: 2000,
        memo: 'Gas',
        balanceCents: 13000,
      }),
      row({
        date: '2026-01-03',
        amountCents: 500,
        memo: 'Coffee',
        balanceCents: 12500,
      }),
    ]);

    expect(openingFor(db, 'Checking')).toEqual({
      cents: 15000,
      date: '2026-01-02',
    });
    expect(balanceFor(db, 'Checking')).toBe(12500);
    db.close();
  });

  it('does not change the opening balance of an existing account on merge', async () => {
    const db = await openDatabase();

    // Deposit 10000 with balance 10000 implies a zero opening (no entry).
    applyCsvImport(db, 'replace', [
      row({
        date: '2026-01-02',
        amountCents: 10000,
        direction: 1,
        memo: 'Pay',
        balanceCents: 10000,
      }),
    ]);
    expect(openingFor(db, 'Checking')).toBeUndefined();

    applyCsvImport(db, 'merge', [
      row({
        date: '2026-01-03',
        amountCents: 2000,
        memo: 'Gas',
        balanceCents: 8000,
      }),
    ]);
    expect(openingFor(db, 'Checking')).toBeUndefined();
    expect(balanceFor(db, 'Checking')).toBe(8000);
    db.close();
  });

  it('accounts for a transfer into a newly created destination account', async () => {
    const db = await openDatabase();

    applyCsvImport(db, 'replace', [
      row({
        date: '2026-01-02',
        accountName: 'Checking',
        transferAccountName: 'Savings',
        memo: 'Move',
        amountCents: 3000,
        balanceCents: 7000,
      }),
      row({
        date: '2026-01-03',
        accountName: 'Savings',
        memo: 'Interest',
        direction: 1,
        amountCents: 100,
        balanceCents: 3100,
      }),
    ]);

    expect(openingFor(db, 'Checking')?.cents).toBe(10000);
    expect(openingFor(db, 'Savings')).toBeUndefined();
    expect(balanceFor(db, 'Checking')).toBe(7000);
    expect(balanceFor(db, 'Savings')).toBe(3100);
    db.close();
  });
});
