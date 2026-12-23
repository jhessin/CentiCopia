/**
 * Pure helpers for the account detail transaction list.
 * Inputs: the selected account and its transactions. Output: display rows with
 * signed amounts and a running total. No DOM or database access lives here so
 * the amount/running-total math stays easy to read and test.
 */

import { toDisplayBalance } from '../core/ledger';
import type { Account, TransactionSummary } from '../db/types';

/** A transaction row plus its running total for the selected account. */
export interface TransactionRow {
  transaction: TransactionSummary;
  runningTotalCents: number;
}

/**
 * Convert a transaction into a signed amount for the selected account.
 * Positive means money came in; negative means money went out.
 * Inputs: one transaction and the selected account id. Output: integer cents.
 */
export function signedAmountForAccount(
  transaction: TransactionSummary,
  accountId: string,
): number {
  if (transaction.kind === 'transfer') {
    // A transfer debits the source and credits the destination.
    return transaction.transferAccountId === accountId
      ? transaction.amountCents
      : -transaction.amountCents;
  }

  // Income adds to the account; an expense subtracts from it.
  return transaction.kind === 'income'
    ? transaction.amountCents
    : -transaction.amountCents;
}

/**
 * Build display rows with a running total for the selected account.
 * The list is sorted oldest-first by the caller; the running total accumulates
 * in that same order so each line shows the balance after that transaction.
 *
 * The starting balance comes from the account's projected balance minus the sum
 * of the visible transactions. That keeps totals correct when an opening-balance
 * transaction exists in the ledger but is not shown in the list.
 * Liabilities are flipped to the "amount owed" display convention.
 */
export function buildTransactionRows(
  account: Account,
  transactions: readonly TransactionSummary[],
): TransactionRow[] {
  const visibleTotalRaw = transactions.reduce(
    (sum, transaction) => sum + signedAmountForAccount(transaction, account.id),
    0,
  );
  // projectedBalanceCents is display-converted; flip liabilities back to raw.
  const projectedRaw =
    account.type === 'liability'
      ? -account.projectedBalanceCents
      : account.projectedBalanceCents;
  let runningRawCents = projectedRaw - visibleTotalRaw;

  return transactions.map((transaction: TransactionSummary): TransactionRow => {
    runningRawCents += signedAmountForAccount(transaction, account.id);
    return {
      transaction,
      // Convert raw ledger sum to the display convention for this account type.
      runningTotalCents: toDisplayBalance(account.type, runningRawCents),
    };
  });
}
