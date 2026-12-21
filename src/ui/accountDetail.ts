/**
 * Selected-account detail panel. Inputs: state.allAccounts,
 * state.allTransactions, and the selected account id. Outputs: detail title,
 * balances, transaction list, and panel visibility. Depends on money helper
 * and the transaction-dialog view handle.
 */

import { html, render } from 'lit-html';
import { formatCents } from '../core/money';
import type { Account, TransactionSummary } from '../db/types';
import * as dom from './dom';
import { showView } from './views';
import { state } from './state';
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
  /**
   * Collect transactions that touch the selected account, in date order.
   * Inputs: selection and in-memory transactions. Output: sorted summaries.
   */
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
   * Render the selected account's transaction list.
   * Inputs: selection and in-memory transactions. Output: DOM.
   */
  function renderAccountTransactions(): void {
    const transactions: TransactionSummary[] = selectedAccountTransactions();
    dom.accountTransactionCount.textContent =
      state.selectedAccountId === null
        ? 'No account selected.'
        : `${transactions.length} transaction${
            transactions.length === 1 ? '' : 's'
          }`;

    if (state.selectedAccountId === null) {
      render(html``, dom.accountTransactionList);
      return;
    }

    if (transactions.length === 0) {
      render(
        html`<li class="empty-state">
          No transactions for this account yet.
        </li>`,
        dom.accountTransactionList,
      );
      return;
    }

    render(
      html`${transactions.map(
        (transaction: TransactionSummary) =>
          html`<li>
            <button
              type="button"
              class="account-item account-item-button"
              @click=${(): void =>
                deps.views.openEditTransactionDialog(transaction)}
            >
              ${transaction.occurredOn} · ${transaction.kind} ·
              ${formatCents(transaction.amountCents)}
            </button>
          </li>`,
      )}`,
      dom.accountTransactionList,
    );
  }

  /**
   * Show either the account list or the selected account's detail panel.
   * Inputs: state selection and busy flag. Output: DOM visibility and text.
   */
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

  /**
   * Reload transactions from the DB, then redraw the selected-account list.
   * Inputs: none. Output: resolves when the list is current.
   * Side effects: replaces the in-memory transaction snapshot and DOM list.
   */
  async function refreshTransactions(): Promise<void> {
    state.allTransactions = await deps.database.getTransactions();
    renderAccountTransactions();
  }

  /**
   * Select an account and show its detail view.
   * Input: account id. Output: none. Side effects: nav/detail DOM.
   */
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
