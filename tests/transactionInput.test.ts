/**
 * Contract tests for the transaction dialog's pure validation. These keep the
 * exact user-facing messages and DB input shape under test without a DOM.
 */

import { describe, expect, it } from 'vitest';
import {
  buildTransactionInput,
  type TransactionFormValues,
} from '../src/ui/transactionInput';

const expenseValues: TransactionFormValues = {
  kind: 'expense',
  amount: '12.34',
  date: '2026-12-21',
  status: 'posted',
  memo: '  lunch  ',
  accountId: 'acct-1',
  transferAccountId: '',
  partyValue: 'name:Corner Store',
  partyNewName: '',
  categoryValue: 'name:Food',
  categoryNewName: '',
};

describe('buildTransactionInput', () => {
  it('builds an expense input from selected names', () => {
    expect(buildTransactionInput(expenseValues)).toEqual({
      kind: 'expense',
      accountId: 'acct-1',
      partyName: 'Corner Store',
      categoryName: 'Food',
      occurredOn: '2026-12-21',
      amountCents: 1234,
      status: 'posted',
      memo: 'lunch',
    });
  });

  it('builds a transfer input and keeps an empty memo null', () => {
    const input = buildTransactionInput({
      ...expenseValues,
      kind: 'transfer',
      transferAccountId: 'acct-2',
      memo: '   ',
    });

    expect(input).toEqual({
      kind: 'transfer',
      accountId: 'acct-1',
      transferAccountId: 'acct-2',
      occurredOn: '2026-12-21',
      amountCents: 1234,
      status: 'posted',
      memo: null,
    });
  });

  it('accepts new party and category names', () => {
    const input = buildTransactionInput({
      ...expenseValues,
      partyValue: 'new',
      partyNewName: '  New Shop ',
      categoryValue: 'new',
      categoryNewName: ' Gifts ',
    });

    expect(input).toMatchObject({
      partyName: 'New Shop',
      categoryName: 'Gifts',
    });
  });

  it('reports the original validation messages', () => {
    expect(() =>
      buildTransactionInput({ ...expenseValues, amount: '0' }),
    ).toThrow('Amount must be a positive number like 12.34.');
    expect(() =>
      buildTransactionInput({ ...expenseValues, date: '12/21/2026' }),
    ).toThrow('Please enter a valid date.');
    expect(() =>
      buildTransactionInput({ ...expenseValues, status: 'done' }),
    ).toThrow('Invalid status.');
    expect(() =>
      buildTransactionInput({ ...expenseValues, partyValue: 'new' }),
    ).toThrow('Please enter a party name.');
    expect(() =>
      buildTransactionInput({ ...expenseValues, categoryValue: 'new' }),
    ).toThrow('Please enter a category name.');
    expect(() =>
      buildTransactionInput({
        ...expenseValues,
        kind: 'transfer',
        transferAccountId: 'acct-1',
      }),
    ).toThrow('Source and destination accounts must be different.');
    expect(() =>
      buildTransactionInput({ ...expenseValues, kind: 'savings' }),
    ).toThrow('Invalid transaction type.');
  });
});
