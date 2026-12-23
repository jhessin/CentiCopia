/**
 * Selected-account detail panel. Inputs: state.allAccounts,
 * state.allTransactions, and the selected account id. Outputs: detail title,
 * balances, transaction list, and panel visibility. Depends on money helper,
 * transaction row math, and the transaction-dialog view handle.
 */

import { html, render } from 'lit-html';
import { formatCents } from '../core/money';
import type { Account, TransactionSummary } from '../db/types';
import {
  buildTransactionRows,
  signedAmountForAccount,
  type TransactionRow,
} from './accountDetailRows';
import * as dom from './dom';
import { state } from './state';
import { showView } from './views';
import type { ViewDeps, ViewHandles } from './types';

/** The selected-account part of the shared view handle object. */
export type AccountDetailView = Pick<
  ViewHandles,
  | 'refreshTransactions'
  | 'renderSelectedAccount'
  | 'renderAccountTransactions'
  | 'selectAccount'
>;

/**
 * Wire the selected-account panel. Input: shared UI dependencies.
 * Output: render and selection handles.
 */
export function setupAccountDetail(deps: ViewDeps): AccountDetailView {
  /** Collect transactions that touch the selected account, oldest-first. */
  function selectedAccountTransactions(): TransactionSummary[] {
    if (state.selectedAccountId === null) return [];
    return state.allTransactions
      .filter(
        (transaction: TransactionSummary): boolean =>
          transaction.accountId === state.selectedAccountId ||
          transaction.transferAccountId === state.selectedAccountId,
      )
      .sort((a: TransactionSummary, b: TransactionSummary): number =>
        a.occurredOn.localeCompare(b.occurredOn),
      );
  }

  /**
   * Build display rows for the selected account, or empty when none.
   * Running totals are computed oldest-first, then rows are reversed so the
   * newest transaction appears at the top like a banking register.
   */
  function transactionRows(): TransactionRow[] {
    const account: Account | undefined = state.allAccounts.find(
      (item: Account): boolean => item.id === state.selectedAccountId,
    );
    if (account === undefined) return [];
    return buildTransactionRows(
      account,
      selectedAccountTransactions(),
    ).reverse();
  }

  /**
   * Render the selected account's transaction list.
   * Shows date, party, signed amount, and running total per row.
   */
  function renderAccountTransactions(): void {
    const rows: TransactionRow[] = transactionRows();
    dom.accountTransactionCount.textContent =
      state.selectedAccountId === null
        ? 'No account selected.'
        : `${rows.length} transaction${rows.length === 1 ? '' : 's'}`;

    if (state.selectedAccountId === null) {
      render(html``, dom.accountTransactionList);
      return;
    }

    if (rows.length === 0) {
      render(
        html`<li class="empty-state">
          No transactions for this account yet.
        </li>`,
        dom.accountTransactionList,
      );
      return;
    }

    render(
      html`<li class="account-transaction-row account-transaction-header">
          <span class="txn-date">Date</span>
          <span class="txn-party">Party</span>
          <span class="txn-amount">Amount</span>
          <span class="txn-running">Running total</span>
        </li>
        ${rows.map((row: TransactionRow) => {
          const transaction: TransactionSummary = row.transaction;
          const accountId: string = state.selectedAccountId as string;
          const amountCents: number = signedAmountForAccount(
            transaction,
            accountId,
          );
          // Party is the primary label; fall back to memo (e.g. opening balance).
          const partyLabel: string =
            transaction.partyName ?? transaction.memo ?? '—';

          return html`<li>
            <button
              type="button"
              class="account-item account-item-button account-transaction-row"
              @click=${(): void =>
                deps.views.openEditTransactionDialog(transaction)}
            >
              <span class="txn-date">${transaction.occurredOn}</span>
              <span class="txn-party">${partyLabel}</span>
              <span class="txn-amount">${formatCents(amountCents)}</span>
              <span class="txn-running"
                >${formatCents(row.runningTotalCents)}</span
              >
            </button>
          </li>`;
        })}`,
      dom.accountTransactionList,
    );
  }

  /** Show either the account list or the selected account's detail panel. */
  function renderSelectedAccount(): void {
    const account: Account | undefined = state.allAccounts.find(
      (item: Account): boolean => item.id === state.selectedAccountId,
    );
    const selected: boolean = account !== undefined;
    dom.accountsPanel.hidden = selected;
    dom.accountDetailPanel.hidden = !selected;
    dom.addAccountPanel.hidden = selected;
    dom.newTransactionButton.disabled =
      state.busy || state.selectedAccountId === null;
    renderAccountTransactions();
    if (account === undefined) return;
    dom.accountDetailTitle.textContent = account.name;
    dom.accountDetailBalance.textContent =
      `${formatCents(account.clearedBalanceCents)} cleared · ` +
      `${formatCents(account.projectedBalanceCents)} projected`;
  }

  /** Reload transactions from the DB, then redraw the selected-account list. */
  async function refreshTransactions(): Promise<void> {
    state.allTransactions = await deps.database.getTransactions();
    renderAccountTransactions();
  }

  /** Select an account and show its detail view. */
  function selectAccount(accountId: string): void {
    state.selectedAccountId = accountId;
    showView('accounts');
    deps.views.renderNavAccountGroups();
    deps.views.renderSelectedAccount();
  }

  return {
    refreshTransactions,
    renderSelectedAccount,
    renderAccountTransactions,
    selectAccount,
  };
}
