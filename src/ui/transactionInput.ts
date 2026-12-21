/**
 * Pure transaction-form validation. Inputs: plain form field strings. Output:
 * a CreateTransactionInput or a thrown Error with the user-facing message.
 * No DOM, DB, or app-state access, so it can be unit tested directly.
 */

import { parseCents } from '../core/money';
import type { CreateTransactionInput, TransactionStatus } from '../db/types';

/** Raw string values read from the transaction dialog fields. */
export interface TransactionFormValues {
  kind: string;
  amount: string;
  date: string;
  status: string;
  memo: string;
  accountId: string;
  transferAccountId: string;
  partyValue: string;
  partyNewName: string;
  categoryValue: string;
  categoryNewName: string;
}

/**
 * Validate form values and build the DB input for create or update.
 * Inputs: TransactionFormValues. Output: CreateTransactionInput.
 * Side effects: none; throws with the same messages the UI showed before.
 */
export function buildTransactionInput(
  values: TransactionFormValues,
): CreateTransactionInput {
  const amountCents = parseCents(values.amount.trim());
  if (amountCents === null || amountCents <= 0) {
    throw new Error('Amount must be a positive number like 12.34.');
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date)) {
    throw new Error('Please enter a valid date.');
  }

  const statusText = values.status;
  if (
    statusText !== 'planned' &&
    statusText !== 'pending' &&
    statusText !== 'posted'
  ) {
    throw new Error('Invalid status.');
  }
  // The checks above narrow the free-form select value to the DB union.
  const status = statusText as TransactionStatus;

  const memo = values.memo.trim();
  const shared = {
    occurredOn: values.date,
    amountCents,
    status,
    memo: memo === '' ? null : memo,
  };

  if (values.kind === 'transfer') {
    if (values.accountId === values.transferAccountId) {
      throw new Error('Source and destination accounts must be different.');
    }
    return {
      kind: 'transfer',
      accountId: values.accountId,
      transferAccountId: values.transferAccountId,
      ...shared,
    };
  }

  if (values.kind === 'expense' || values.kind === 'income') {
    let partyName = '';
    if (values.partyValue === 'new') {
      partyName = values.partyNewName.trim();
      if (partyName.length === 0) {
        throw new Error('Please enter a party name.');
      }
    } else if (values.partyValue.startsWith('name:')) {
      partyName = values.partyValue.slice(5);
    } else {
      throw new Error('Please choose a party.');
    }

    let categoryName: string | undefined;
    if (values.categoryValue === 'new') {
      categoryName = values.categoryNewName.trim();
      if (categoryName.length === 0) {
        throw new Error('Please enter a category name.');
      }
    } else if (values.categoryValue.startsWith('name:')) {
      categoryName = values.categoryValue.slice(5);
    } else {
      throw new Error('Please choose a category.');
    }

    return {
      kind: values.kind,
      accountId: values.accountId,
      partyName,
      categoryName,
      ...shared,
    };
  }

  throw new Error('Invalid transaction type.');
}
