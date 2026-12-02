import type { AccountType } from '../db/types';

export const INCOME_ACCOUNT_ID: string = '00000000-0000-4000-8000-000000000101';
export const EXPENSES_ACCOUNT_ID: string =
  '00000000-0000-4000-8000-000000000102';
export const OPENING_BALANCES_ACCOUNT_ID: string =
  '00000000-0000-4000-8000-000000000103';
export const DEFAULT_BUDGET_ID: string = '00000000-0000-4000-8000-000000000001';

export interface EntryDraft {
  accountId: string;
  amountCents: number;
  categoryId?: string | null;
}

/**
 * Entries for an account's opening balance. For a liability the user
 * enters the amount owed, which is stored as a negative (credit) entry.
 */
export function buildOpeningEntries(
  accountId: string,
  type: AccountType,
  balanceCents: number,
): EntryDraft[] {
  if (balanceCents === 0) return [];

  const accountSide: number =
    type === 'liability' ? -balanceCents : balanceCents;

  return [
    { accountId, amountCents: accountSide },
    { accountId: OPENING_BALANCES_ACCOUNT_ID, amountCents: -accountSide },
  ];
}

/**
 * Entries for spending (expense) or earning (income) with one account.
 * The category belongs to the counter leg: it says what the money bought
 * or where it came from, not which account it touched.
 */
export function buildCashflowEntries(
  kind: 'expense' | 'income',
  accountId: string,
  amountCents: number,
  categoryId: string | null,
): EntryDraft[] {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    throw new Error('Amount must be a positive whole number of cents.');
  }

  const counterAccountId: string =
    kind === 'expense' ? EXPENSES_ACCOUNT_ID : INCOME_ACCOUNT_ID;
  const direction: number = kind === 'expense' ? -1 : 1;

  return [
    { accountId, amountCents: direction * amountCents },
    {
      accountId: counterAccountId,
      amountCents: -direction * amountCents,
      categoryId,
    },
  ];
}

/** Entries for moving money between two of the user's own accounts. */
export function buildTransferEntries(
  fromAccountId: string,
  toAccountId: string,
  amountCents: number,
): EntryDraft[] {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    throw new Error('Amount must be a positive whole number of cents.');
  }

  if (fromAccountId === toAccountId) {
    throw new Error('A transfer needs two different accounts.');
  }

  return [
    { accountId: fromAccountId, amountCents: -amountCents },
    { accountId: toAccountId, amountCents },
  ];
}

/**
 * A transaction is balanced when its entries are non-zero integer cents
 * that sum to exactly zero. Positive = debit.
 */
export function isBalanced(amounts: readonly number[]): boolean {
  if (amounts.length < 2) return false;

  let sum: number = 0;

  for (const amount of amounts) {
    if (!Number.isSafeInteger(amount) || amount === 0) return false;
    sum += amount;
  }

  return sum === 0;
}

/**
 * Convert the raw sum of an account's entries into the balance a user
 * expects: money held for assets, amount owed for liabilities.
 */
export function toDisplayBalance(
  type: AccountType,
  rawSumCents: number,
): number {
  return type === 'liability' ? 0 - rawSumCents : rawSumCents;
}

/** Net worth = assets held minus liabilities owed. */
export function netWorth(
  accounts: readonly { type: AccountType; balanceCents: number }[],
): number {
  let total: number = 0;

  for (const account of accounts) {
    if (account.type === 'asset') total += account.balanceCents;
    else if (account.type === 'liability') total -= account.balanceCents;
  }

  return total;
}
