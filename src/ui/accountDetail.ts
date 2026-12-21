/**
 * Selected-account detail panel. Inputs: state.allAccounts,
 * state.allTransactions, and the selected account id. Outputs: detail title,
 * balances, transaction list, and panel visibility. Depends on money helper
 * and the transaction-dialog view handle.
 */

import { formatCents } from '../core/money';
import type { Account, TransactionSummary } from '../db/types';
import * as dom from './dom';
import { showView } from './views';
import { state } from './state';
import type { ViewDeps, ViewHandles } from './types';

/** The selected-account part of the shared view handle object. */
export type AccountDetailView = Pick<
  ViewHandles,
  'renderSelectedAccount' | 'renderAccountTransactions' | 'selectAccount'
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
    dom.accountTransactionList.replaceChildren();
    dom.accountTransactionCount.textContent =
      state.selectedAccountId === null
        ? 'No account selected.'
        : `${transactions.length} transaction${
            transactions.length === 1 ? '' : 's'
          }`;

    if (state.selectedAccountId === null) return;

    if (transactions.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'empty-state';
      empty.textContent = 'No transactions for this account yet.';
      dom.accountTransactionList.append(empty);
      return;
    }

    for (const transaction of transactions) {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'account-item account-item-button';
      button.textContent = `${transaction.occurredOn} · ${transaction.kind} · ${formatCents(transaction.amountCents)}`;
      button.addEventListener('click', (): void => {
        deps.views.openEditTransactionDialog(transaction);
      });
      item.append(button);
      dom.accountTransactionList.append(item);
    }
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
    renderSelectedAccount,
    renderAccountTransactions,
    selectAccount,
  };
}
