/**
 * CSV import rules. Input is one raw record plus the user's column mapping;
 * output is a typed row that the database worker can import. This file has no
 * DOM or SQL dependencies so the rules are easy to unit test.
 */

import { isIsoDate } from './dates';
import { parseCents } from './money';

export { parseCsv, parseCsvLine, type ParsedCsv } from './csvParse';

export const CSV_COLUMNS = [
  'ignore',
  'date',
  'amount',
  'debit',
  'credit',
  'balance',
  'account',
  'transferAccount',
  'party',
  'category',
  'memo',
  'status',
] as const;

export type CsvColumn = (typeof CSV_COLUMNS)[number];

export type ImportStatus = 'planned' | 'pending' | 'posted';

export interface CsvRow {
  date: string;
  accountName: string;
  transferAccountName: string | null;
  partyName: string | null;
  categoryName: string | null;
  amountCents: number;
  direction: -1 | 1;
  status: ImportStatus;
  memo: string | null;
  /**
   * Running/ending balance from a Balance column, when mapped.
   * Used to calculate an opening balance; null when not provided.
   */
  balanceCents: number | null;
}

/** True when a mapped header should be used; ignored columns are skipped. */
export function isMapped(column: CsvColumn): boolean {
  return column !== 'ignore';
}

/** Accept YYYY-MM-DD and common M/D/YYYY bank formats; return ISO or ''. */
export function normalizeDate(value: string): string {
  const text: string = value.trim();
  if (isIsoDate(text)) return text;

  const match: RegExpExecArray | null =
    /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/.exec(text);
  if (match === null) return '';

  const [, month, day, year] = match;
  const iso: string = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  return isIsoDate(iso) ? iso : '';
}

function normalizeStatus(value: string): ImportStatus {
  const text: string = value.trim().toLowerCase();
  if (text === 'pending' || text === 'planned') return text;
  return 'posted';
}

/** Accept common bank-export number formats before handing digits to parseCents. */
function cleanNumber(value: string): string {
  const text: string = value
    .replace(/[$€£\s]/g, '')
    .replace(/[–—]/g, '-')
    .trim();
  const parenthesized: RegExpExecArray | null = /^\((.*)\)$/.exec(text);
  return parenthesized === null ? text : `-${parenthesized[1]}`;
}

function abbreviate(text: string, maxLength: number = 100): string {
  const clean: string = text.trim();
  return clean.slice(0, maxLength);
}

/**
 * Convert one raw CSV record into a ledger row. Throws a plain-language error
 * when required fields are missing, so the UI can show it before importing.
 */
export function mapCsvRow(
  cells: readonly string[],
  mapping: readonly CsvColumn[],
  accountRenames: ReadonlyMap<string, string>,
): CsvRow {
  const values: Record<CsvColumn, string> = {
    ignore: '',
    date: '',
    amount: '',
    debit: '',
    credit: '',
    balance: '',
    account: '',
    transferAccount: '',
    party: '',
    category: '',
    memo: '',
    status: '',
  };

  mapping.forEach((column: CsvColumn, index: number): void => {
    if (isMapped(column)) values[column] = cells[index]?.trim() ?? '';
  });

  const date: string = normalizeDate(values.date);
  if (!isIsoDate(date)) {
    throw new Error('Every row needs a valid date in YYYY-MM-DD format.');
  }

  let accountName: string = values.account;
  if (accountRenames.has(accountName)) {
    accountName = accountRenames.get(accountName) ?? accountName;
  }
  if (accountName.length === 0) {
    throw new Error('Every row needs an account name.');
  }

  const transferNameRaw: string = values.transferAccount;
  let transferAccountName: string | null = null;
  if (transferNameRaw.length > 0) {
    transferAccountName =
      accountRenames.get(transferNameRaw) ?? transferNameRaw;
    if (transferAccountName === accountName) {
      throw new Error('The account and transfer account must be different.');
    }
  }

  let signedText: string = values.amount;
  if (signedText.length === 0) {
    const debit: string = values.debit;
    const credit: string = values.credit;
    if (debit.length > 0 && parseCents(cleanNumber(debit)) !== 0) {
      // A debit column always means money out, so force a negative sign.
      signedText = `-${cleanNumber(debit).replace(/^-/, '')}`;
    } else if (credit.length > 0 && parseCents(cleanNumber(credit)) !== 0) {
      // A credit column always means money in, so force a positive sign.
      // Some exports include a minus; the column meaning wins over the sign.
      signedText = cleanNumber(credit).replace(/^-/, '');
    }
  }

  const signedCents: number | null = parseCents(cleanNumber(signedText));
  if (signedCents === null || signedCents === 0) {
    throw new Error('Every row needs an amount that is not zero.');
  }

  // Optional running balance (e.g. bank "Balance" column). Invalid/blank is null.
  const balanceCents: number | null =
    values.balance.length > 0 ? parseCents(cleanNumber(values.balance)) : null;

  const memo: string = values.memo;
  return {
    date,
    accountName: abbreviate(accountName),
    transferAccountName:
      transferAccountName === null ? null : abbreviate(transferAccountName),
    partyName: values.party.length > 0 ? abbreviate(values.party) : null,
    categoryName:
      values.category.length > 0 ? abbreviate(values.category) : null,
    amountCents: Math.abs(signedCents),
    direction: signedCents < 0 ? -1 : 1,
    status: normalizeStatus(values.status),
    memo: memo.length > 0 ? abbreviate(memo, 200) : null,
    balanceCents,
  };
}

/** Direction is determined by the sign of the mapped amount or debit/credit. */
export function csvRowKind(row: CsvRow): 'expense' | 'income' | 'transfer' {
  return row.transferAccountName !== null
    ? 'transfer'
    : row.direction < 0
      ? 'expense'
      : 'income';
}

/**
 * A stable key for duplicate checks. Memo is included so two identical
 * groceries purchases on one day are still both imported.
 */
export function csvDuplicateKey(row: CsvRow): string {
  return [
    row.accountName.trim().toLowerCase(),
    row.date,
    String(row.amountCents),
    (row.memo ?? '').trim().toLowerCase(),
  ].join('|');
}
