/**
 * Derive and record an opening balance from a CSV Balance column. Input is an
 * account name (trimmed/lowercased by the caller), the account's newly created
 * database id, and the CSV rows that were actually imported; output is an
 * optional opening transaction in SQLite. Split from csvImportSupport.ts to
 * keep that file near the ~200-line cap.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';
import { normalizeAccountName } from '../core/accounts';
import type { CsvRow } from '../core/csv';
import { buildOpeningEntries, DEFAULT_BUDGET_ID } from '../core/ledger';

/** Match account names the same way as the DB lookup (trim and ignore case). */
function sameAccount(name: string, accountName: string): boolean {
  return normalizeAccountName(name).toLowerCase() === accountName.toLowerCase();
}

/**
 * Return the signed change to one account from a CSV row, or null when the row
 * does not touch that account. Transfers move money out of the source account
 * and into the destination; other rows follow their debit/credit direction.
 */
function signedChange(row: CsvRow, accountName: string): number | null {
  const isSource = sameAccount(row.accountName, accountName);
  const isDestination =
    row.transferAccountName !== null &&
    sameAccount(row.transferAccountName, accountName);
  if (!isSource && !isDestination) return null;

  let signed = 0;
  if (isSource) {
    signed +=
      row.transferAccountName !== null
        ? -row.amountCents
        : row.direction * row.amountCents;
  }
  if (isDestination) signed += row.amountCents;
  return signed;
}

/**
 * Score one candidate chronological order by comparing adjacent balances.
 * For a correct order, next balance = current balance + next row's signed change.
 * Same-day bank rows are often shuffled, so dates alone cannot settle their
 * order; the Balance column itself tells us which way the rows run.
 */
function balanceAgreement(
  rows: readonly CsvRow[],
  accountName: string,
): number {
  let score = 0;
  for (let i = 0; i + 1 < rows.length; i++) {
    const current = rows[i];
    const next = rows[i + 1];
    if (current.balanceCents === null || next.balanceCents === null) continue;
    if (!sameAccount(current.accountName, accountName)) continue;
    if (!sameAccount(next.accountName, accountName)) continue;
    const change = signedChange(next, accountName);
    if (change === null) continue;
    score += next.balanceCents - current.balanceCents === change ? 1 : -1;
  }
  return score;
}

/**
 * Derive the opening balance (in cents) implied by a mapped Balance column.
 * The Balance value is the account balance after that row's transaction.
 *
 * Choose chronological order using adjacent balance agreement first, then
 * descending/ascending dates as a fallback. Every row with a Balance value
 * gives opening = balance - cumulative change through that row; return the last
 * such value so a partial Balance column still works.
 */
export function openingBalanceFromRows(
  accountName: string,
  rows: readonly CsvRow[],
): { openingCents: number | null; earliestDate: string | null } {
  const relevant = rows.filter(
    (row) => signedChange(row, accountName) !== null,
  );
  if (relevant.length === 0) return { openingCents: null, earliestDate: null };

  const forward = relevant;
  const backward = [...relevant].reverse();
  const forwardScore = balanceAgreement(forward, accountName);
  const backwardScore = balanceAgreement(backward, accountName);
  const newestFirst = forward[0].date > forward[forward.length - 1].date;
  const chronological =
    forwardScore !== backwardScore
      ? forwardScore > backwardScore
        ? forward
        : backward
      : newestFirst
        ? backward
        : forward;

  let cumulative = 0;
  let openingCents: number | null = null;
  let earliestDate: string | null = null;

  for (const row of chronological) {
    if (earliestDate === null || row.date < earliestDate) {
      earliestDate = row.date;
    }
    cumulative += signedChange(row, accountName) ?? 0;
    // The Balance column belongs to the row's source (Account column) only.
    if (
      row.balanceCents !== null &&
      sameAccount(row.accountName, accountName)
    ) {
      openingCents = row.balanceCents - cumulative;
    }
  }

  return { openingCents, earliestDate };
}

/**
 * Record an opening-balance transaction when the Balance column implies one.
 * Only call for accounts created by this import, passing the rows that were
 * actually imported (duplicates already skipped).
 */
export function applyOpeningBalanceFromRows(
  db: Database,
  accountId: string,
  accountName: string,
  rows: readonly CsvRow[],
): void {
  const { openingCents, earliestDate } = openingBalanceFromRows(
    accountName,
    rows,
  );
  // A zero opening matches account creation, which stores no opening entry.
  if (openingCents === null || earliestDate === null || openingCents === 0) {
    return;
  }

  // Accounts created by CSV import are plain asset accounts.
  const entries = buildOpeningEntries(accountId, 'asset', openingCents);
  if (entries.length === 0) return;

  const transactionId: string = crypto.randomUUID();
  db.exec({
    sql: `INSERT INTO transactions (id, occurred_on, memo, status)
          VALUES ($id, $occurredOn, 'Opening balance', 'posted')`,
    // Date the opening at the earliest imported row so running totals read
    // correctly from oldest to newest.
    bind: { $id: transactionId, $occurredOn: earliestDate },
  });

  for (const entry of entries) {
    db.exec({
      sql: `INSERT INTO entries (id, transaction_id, account_id, amount_cents, budget_id)
            VALUES ($id, $transactionId, $accountId, $amount, $budgetId)`,
      bind: {
        $id: crypto.randomUUID(),
        $transactionId: transactionId,
        $accountId: entry.accountId,
        $amount: entry.amountCents,
        $budgetId: DEFAULT_BUDGET_ID,
      },
    });
  }
}
