import type {
  AccountType,
  TransactionKind,
  TransactionStatus,
  TransactionSummary,
} from './types';
import { isAccountType } from './account.mapper';

export interface TransactionRow {
  id: string;
  occurred_on: string;
  status: TransactionStatus;
  memo: string | null;
  party_name: string | null;
  account_id: string;
  account_name: string;
  account_type: AccountType;
  amount_cents: number;
  category_name: string | null;
}

export function isTransactionRow(value: unknown): value is TransactionRow {
  if (typeof value !== 'object' || value === null) return false;

  const row = value as Record<string, unknown>;

  return (
    typeof row.id === 'string' &&
    typeof row.occurred_on === 'string' &&
    (row.status === 'planned' ||
      row.status === 'pending' ||
      row.status === 'posted') &&
    (row.memo === null || typeof row.memo === 'string') &&
    (row.party_name === null || typeof row.party_name === 'string') &&
    typeof row.account_id === 'string' &&
    typeof row.account_name === 'string' &&
    isAccountType(row.account_type) &&
    typeof row.amount_cents === 'number' &&
    (row.category_name === null || typeof row.category_name === 'string')
  );
}

interface TransactionLegs {
  account: TransactionRow;
  counter: TransactionRow | null;
}

function pickLegs(rows: readonly TransactionRow[]): TransactionLegs {
  const counter: TransactionRow | undefined = rows.find(
    (row) => row.account_type === 'income' || row.account_type === 'expense',
  );
  const others: readonly TransactionRow[] = counter
    ? rows.filter((row) => row !== counter)
    : rows;
  const account: TransactionRow =
    others.find((row) => row.amount_cents < 0) ?? others[0];

  return { account, counter: counter ?? null };
}

function kindOf(counter: TransactionRow | null): TransactionKind {
  if (counter === null) return 'transfer';
  return counter.account_type === 'income' ? 'income' : 'expense';
}

function findTransferDestination(
  rows: readonly TransactionRow[],
  source: TransactionRow,
): TransactionRow | null {
  return rows.find((row) => row !== source) ?? null;
}

function mapTransaction(rows: readonly TransactionRow[]): TransactionSummary {
  const legs: TransactionLegs = pickLegs(rows);
  const destination: TransactionRow | null =
    legs.counter === null ? findTransferDestination(rows, legs.account) : null;

  return {
    id: legs.account.id,
    accountId: legs.account.account_id,
    transferAccountId: destination?.account_id ?? null,
    occurredOn: legs.account.occurred_on,
    status: legs.account.status,
    kind: kindOf(legs.counter),
    amountCents: Math.abs(legs.account.amount_cents),
    accountName: legs.account.account_name,
    transferAccountName: destination?.account_name ?? null,
    partyName: legs.account.party_name,
    categoryName: legs.counter?.category_name ?? null,
    memo: legs.account.memo,
  };
}

export function mapTransactions(
  rows: readonly TransactionRow[],
): TransactionSummary[] {
  const groups = new Map<string, TransactionRow[]>();

  for (const row of rows) {
    const group = groups.get(row.id) ?? [];
    group.push(row);
    groups.set(row.id, group);
  }

  return [...groups.values()].map(mapTransaction);
}
