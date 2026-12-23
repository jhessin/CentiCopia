/**
 * Contract tests for CSV parsing and row mapping. These stay pure: no DOM and
 * no database. A change here should break only when import behavior changes.
 */

import { describe, expect, it } from 'vitest';
import {
  csvDuplicateKey,
  csvRowKind,
  mapCsvRow,
  parseCsv,
  type CsvColumn,
} from '../src/core/csv';

const basicMapping: CsvColumn[] = [
  'date',
  'account',
  'amount',
  'party',
  'category',
  'memo',
];

describe('parseCsv', () => {
  it('splits quoted fields containing commas and escaped quotes', () => {
    const parsed = parseCsv(
      'Date,Memo\r\n2026-01-01,"Shop, ""Main"" store"\r\n',
    );

    expect(parsed.headers).toEqual(['Date', 'Memo']);
    expect(parsed.rows).toEqual([['2026-01-01', 'Shop, "Main" store']]);
  });

  it('keeps newlines inside quoted fields and ignores blank lines', () => {
    const parsed = parseCsv(
      'Date,Memo\n2026-01-02,"first\nsecond"\n\n2026-01-03,"next"\n',
    );

    expect(parsed.rows).toEqual([
      ['2026-01-02', 'first\nsecond'],
      ['2026-01-03', 'next'],
    ]);
  });
});

describe('mapCsvRow', () => {
  it('maps a negative amount to an expense row', () => {
    const row = mapCsvRow(
      ['2026-01-01', 'Main Checking', '-12.34', 'Store', 'Food', 'Lunch'],
      basicMapping,
      new Map(),
    );

    expect(row).toEqual({
      date: '2026-01-01',
      accountName: 'Main Checking',
      transferAccountName: null,
      partyName: 'Store',
      categoryName: 'Food',
      amountCents: 1234,
      direction: -1,
      status: 'posted',
      memo: 'Lunch',
      balanceCents: null,
    });
    expect(csvRowKind(row)).toBe('expense');
  });

  it('uses debit and credit columns as an alternative to one amount', () => {
    const mapping: CsvColumn[] = [
      'date',
      'account',
      'debit',
      'credit',
      'party',
    ];
    const out = mapCsvRow(
      ['2026-01-02', 'Main Checking', '', '100.00', 'Employer'],
      mapping,
      new Map(),
    );
    const incoming = mapCsvRow(
      ['2026-01-03', 'Main Checking', '20.00', '', 'Store'],
      mapping,
      new Map(),
    );

    expect(out.direction).toBe(1);
    expect(out.amountCents).toBe(10000);
    expect(csvRowKind(out)).toBe('income');
    expect(incoming.direction).toBe(-1);
    expect(incoming.amountCents).toBe(2000);
  });

  it('treats debit as money out and credit as money in for bank exports', () => {
    // Real export shape: separate Debit/Credit columns, bank-style dates.
    const mapping: CsvColumn[] = [
      'account',
      'date',
      'ignore',
      'memo',
      'debit',
      'credit',
      'status',
      'ignore',
    ];

    const debitRow = mapCsvRow(
      [
        'XXXXXX2848',
        '12/16/2026',
        '',
        'VILLAGE OF MULLE SALE',
        '230.35',
        '',
        'Posted',
        '328.81',
      ],
      mapping,
      new Map(),
    );
    const creditRow = mapCsvRow(
      [
        'XXXXXX2848',
        '12/15/2026',
        '',
        'NEB WORKFORCE UIPAYMENT ****1608',
        '',
        '395.00',
        'Posted',
        '578.46',
      ],
      mapping,
      new Map(),
    );

    expect(debitRow.date).toBe('2026-12-16');
    expect(debitRow.amountCents).toBe(23035);
    expect(debitRow.direction).toBe(-1);
    expect(csvRowKind(debitRow)).toBe('expense');

    expect(creditRow.date).toBe('2026-12-15');
    expect(creditRow.amountCents).toBe(39500);
    expect(creditRow.direction).toBe(1);
    expect(csvRowKind(creditRow)).toBe('income');

    // Column meaning wins: a signed credit value is still money in.
    const signedCredit = mapCsvRow(
      ['XXXXXX2848', '12/15/2026', '', 'Refund', '', '-59.51', 'Posted', ''],
      mapping,
      new Map(),
    );
    expect(signedCredit.direction).toBe(1);
    expect(signedCredit.amountCents).toBe(5951);
  });

  it('reads an optional balance column for opening-balance calculation', () => {
    const mapping: CsvColumn[] = [
      'account',
      'date',
      'ignore',
      'memo',
      'debit',
      'credit',
      'status',
      'balance',
    ];
    const row = mapCsvRow(
      [
        'XXXXXX2848',
        '12/16/2026',
        '',
        'VILLAGE OF MULLE SALE',
        '230.35',
        '',
        'Posted',
        '328.81',
      ],
      mapping,
      new Map(),
    );

    expect(row.balanceCents).toBe(32881);
  });

  it('normalizes common bank dates and currency amounts', () => {
    const row = mapCsvRow(
      ['3/4/2026', 'Checking', '($1,234.56)', '', '', 'Refund'],
      basicMapping,
      new Map(),
    );

    expect(row.date).toBe('2026-03-04');
    expect(row.amountCents).toBe(123456);
    expect(row.direction).toBe(-1);
  });

  it('maps rows with a transfer account to transfers', () => {
    const mapping: CsvColumn[] = [
      'date',
      'account',
      'amount',
      'transferAccount',
    ];
    const row = mapCsvRow(
      ['2026-01-04', 'Checking', '-50.00', 'Savings'],
      mapping,
      new Map([['Checking', 'Main Checking']]),
    );

    expect(row.accountName).toBe('Main Checking');
    expect(row.transferAccountName).toBe('Savings');
    expect(csvRowKind(row)).toBe('transfer');
  });

  it('rejects invalid required fields with plain errors', () => {
    expect(() =>
      mapCsvRow(
        ['not-a-date', 'Checking', '1.00', '', '', ''],
        basicMapping,
        new Map(),
      ),
    ).toThrow('valid date');
    expect(() =>
      mapCsvRow(
        ['2026-01-01', '', '1.00', '', '', ''],
        basicMapping,
        new Map(),
      ),
    ).toThrow('account name');
    expect(() =>
      mapCsvRow(
        ['2026-01-01', 'Checking', '', '', '', ''],
        basicMapping,
        new Map(),
      ),
    ).toThrow('not zero');
  });
});

describe('csvDuplicateKey', () => {
  it('ignores account case and keeps memo differences', () => {
    const base = {
      date: '2026-01-01',
      accountName: 'Checking',
      transferAccountName: null,
      partyName: null,
      categoryName: null,
      amountCents: 100,
      direction: -1 as const,
      status: 'posted' as const,
      memo: 'Coffee',
      balanceCents: null,
    };
    const same = { ...base, accountName: 'checking' };
    const different = { ...base, memo: 'Tea' };

    expect(csvDuplicateKey(base)).toBe(csvDuplicateKey(same));
    expect(csvDuplicateKey(base)).not.toBe(csvDuplicateKey(different));
  });
});
