/**
 * Pure contract tests for deriving an opening balance from a CSV Balance column.
 * Checks both export orders, same-day ordering, transfers, and normalization.
 */

import { describe, expect, it } from 'vitest';
import { openingBalanceFromRows } from '../src/db/csvOpeningBalance';
import type { CsvRow } from '../src/core/csv';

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

describe('openingBalanceFromRows', () => {
  it('derives the same opening from newest-first and oldest-first exports', () => {
    // Chronological history: opening 15000, -2000 gas, -500 coffee => 12500.
    const chronological = [
      row({
        date: '2026-01-02',
        memo: 'Gas',
        amountCents: 2000,
        balanceCents: 13000,
      }),
      row({
        date: '2026-01-03',
        memo: 'Coffee',
        amountCents: 500,
        balanceCents: 12500,
      }),
    ];

    expect(
      openingBalanceFromRows('Checking', [...chronological].reverse()),
    ).toEqual({
      openingCents: 15000,
      earliestDate: '2026-01-02',
    });
    expect(openingBalanceFromRows('Checking', chronological)).toEqual({
      openingCents: 15000,
      earliestDate: '2026-01-02',
    });
  });

  it('honors file order for rows on the same date', () => {
    // Both rows are on 2026-01-03. Newest-first file: coffee is last.
    const rows = [
      row({
        date: '2026-01-03',
        memo: 'Coffee',
        amountCents: 500,
        balanceCents: 12500,
      }),
      row({
        date: '2026-01-03',
        memo: 'Paper',
        amountCents: 200,
        balanceCents: 13000,
      }),
    ];
    // Chronological: paper (-200) then coffee (-500): 13000 after paper,
    // 12500 after coffee => opening 13200.
    expect(openingBalanceFromRows('Checking', rows).openingCents).toBe(13200);
  });

  it('returns null when no Balance value is present', () => {
    expect(openingBalanceFromRows('Checking', [row()]).openingCents).toBeNull();
  });

  it('includes transfer legs for both source and destination accounts', () => {
    // Checking sends 3000 to Savings; Savings' balance column is on its own row.
    const rows = [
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
    ];
    // Checking: 7000 after -3000 => opening 10000.
    // Savings: +3000 transfer in, +100 interest => 3100 after => opening 0.
    expect(openingBalanceFromRows('checking', rows).openingCents).toBe(10000);
    expect(openingBalanceFromRows('Savings', rows).openingCents).toBe(0);
  });
});
