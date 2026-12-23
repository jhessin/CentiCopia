/**
 * Contract tests for account-detail row math. Pure: no DOM, no DB.
 * Confirms signed amounts and running totals match the selected account.
 */

import { describe, expect, it } from 'vitest';
import {
  buildTransactionRows,
  signedAmountForAccount,
} from '../src/ui/accountDetailRows';
import type { Account, TransactionSummary } from '../src/db/types';

const account: Account = {
  id: 'acct-1',
  name: 'Checking',
  type: 'asset',
  subtype: 'checking',
  clearedBalanceCents: 0,
  projectedBalanceCents: 0,
  openingDate: null,
  isHidden: false,
  isArchived: false,
  createdAt: '2026-01-01T00:00:00Z',
};

function tx(
  partial: Partial<TransactionSummary> &
    Pick<TransactionSummary, 'id' | 'kind' | 'amountCents' | 'occurredOn'>,
): TransactionSummary {
  return {
    status: 'posted',
    memo: null,
    partyName: null,
    accountId: 'acct-1',
    accountName: 'Checking',
    transferAccountId: null,
    transferAccountName: null,
    categoryName: null,
    ...partial,
  };
}

describe('signedAmountForAccount', () => {
  it('treats income as positive and expense as negative', () => {
    expect(
      signedAmountForAccount(
        tx({
          id: 't1',
          kind: 'income',
          amountCents: 5000,
          occurredOn: '2026-01-01',
        }),
        'acct-1',
      ),
    ).toBe(5000);
    expect(
      signedAmountForAccount(
        tx({
          id: 't2',
          kind: 'expense',
          amountCents: 2500,
          occurredOn: '2026-01-01',
        }),
        'acct-1',
      ),
    ).toBe(-2500);
  });

  it('treats transfer as out for source and in for destination', () => {
    const transfer = tx({
      id: 't3',
      kind: 'transfer',
      amountCents: 1000,
      occurredOn: '2026-01-01',
      accountId: 'acct-1',
      transferAccountId: 'acct-2',
    });
    expect(signedAmountForAccount(transfer, 'acct-1')).toBe(-1000);
    expect(signedAmountForAccount(transfer, 'acct-2')).toBe(1000);
  });
});

describe('buildTransactionRows', () => {
  it('accumulates a running total in list order', () => {
    // Projected balance matches the net of visible transactions (no opening).
    const rows = buildTransactionRows(
      { ...account, projectedBalanceCents: 6500 },
      [
        tx({
          id: 't1',
          kind: 'income',
          amountCents: 10000,
          occurredOn: '2026-01-01',
          partyName: 'Employer',
        }),
        tx({
          id: 't2',
          kind: 'expense',
          amountCents: 2500,
          occurredOn: '2026-01-02',
          partyName: 'Store',
        }),
        tx({
          id: 't3',
          kind: 'expense',
          amountCents: 1000,
          occurredOn: '2026-01-03',
          partyName: 'Cafe',
        }),
      ],
    );

    expect(rows.map((r) => r.runningTotalCents)).toEqual([10000, 7500, 6500]);
    expect(rows[1].transaction.partyName).toBe('Store');
  });

  it('includes hidden opening balance so the final total matches account balance', () => {
    // Opening balance is 15000 but hidden from the list; visible net is -2500.
    // Projected balance (from DB) is 12500, which the final row must match.
    const rows = buildTransactionRows(
      { ...account, projectedBalanceCents: 12500 },
      [
        tx({
          id: 't2',
          kind: 'expense',
          amountCents: 2000,
          occurredOn: '2026-01-02',
          partyName: 'Gas',
        }),
        tx({
          id: 't3',
          kind: 'expense',
          amountCents: 500,
          occurredOn: '2026-01-03',
          partyName: 'Coffee',
        }),
      ],
    );

    expect(rows.map((r) => r.runningTotalCents)).toEqual([13000, 12500]);
  });

  it('flips running total for liability display (amount owed)', () => {
    const card: Account = {
      ...account,
      id: 'cc',
      type: 'liability',
      subtype: 'credit_card',
      name: 'Card',
      // Raw net is -3000 (owed 3000); liability display stores 3000.
      projectedBalanceCents: 3000,
    };
    const rows = buildTransactionRows(card, [
      tx({
        id: 't1',
        kind: 'expense',
        amountCents: 5000,
        occurredOn: '2026-01-01',
        accountId: 'cc',
      }),
      tx({
        id: 't2',
        kind: 'income',
        amountCents: 2000,
        occurredOn: '2026-01-02',
        accountId: 'cc',
      }),
    ]);
    // Raw: -5000 then -3000. Liability display flips sign => owed 5000 then 3000.
    expect(rows.map((r) => r.runningTotalCents)).toEqual([5000, 3000]);
  });
});
