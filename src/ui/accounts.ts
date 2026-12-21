/**
 * Account list rendering. Inputs: state.allAccounts and the filter checkboxes.
 * Outputs: account cards, account count, and projected net worth in the static
 * DOM. Depends on ledger/money helpers, shared state, and small UI helpers.
 */

import { html, render, type TemplateResult } from 'lit-html';
import { netWorth } from '../core/ledger';
import { formatCents } from '../core/money';
import type { Account, AccountSubtype } from '../db/types';
import * as dom from './dom';
import { formatAccountType } from './helpers';
import { state } from './state';
import type { ViewDeps, ViewHandles } from './types';

/** The account-list part of the shared view handle object. */
export type AccountsView = Pick<
  ViewHandles,
  'renderAccounts' | 'refreshAccounts' | 'isAccountSubtype'
>;

/** Known account subtypes, in the order the sidebar shows them. */
export const accountTypes: ReadonlySet<string> = new Set<AccountSubtype>([
  'checking',
  'savings',
  'cash',
  'gift_card',
  'credit_card',
  'loan',
  'other',
]);

/**
 * Report whether an account is a system/admin account.
 * Input: account. Output: true when its type is not asset or liability.
 */
export function isAdmin(account: Account): boolean {
  return !['asset', 'liability'].includes(account.type);
}

/**
 * Guard a string against the known account subtype keys.
 * Input: subtype string. Output: type predicate result.
 */
export function isAccountSubtype(value: string): value is AccountSubtype {
  return accountTypes.has(value);
}

/**
 * Wire account rendering and the filter checkboxes.
 * Input: shared UI dependencies. Output: render/refresh handles.
 */
export function setupAccounts(deps: ViewDeps): AccountsView {
  /**
   * Build one account card with rename/hide/archive callbacks.
   * Input: account. Output: lit-html row template.
   */
  function accountItem(account: Account): TemplateResult {
    const inactive: boolean =
      account.isHidden || account.isArchived || isAdmin(account);
    const cleared = formatCents(account.clearedBalanceCents);
    const projected = formatCents(account.projectedBalanceCents);
    const balanceText =
      account.type === 'liability'
        ? `${cleared} cleared · ${projected} projected owed`
        : `${cleared} cleared · ${projected} projected`;

    return html`<li class="account-item${inactive ? ' is-inactive' : ''}">
      <div class="account-details">
        <strong>${account.name}</strong>
        <span>${formatAccountType(account.subtype)}</span>
        <small title="Account ID">${account.id}</small>
      </div>
      <span class="account-balance">${balanceText}</span>
      <span class="account-badge">${account.type}</span>
      <div class="account-actions">
        ${
          isAdmin(account)
            ? 'Admin accounts cannot be modified.'
            : html`<button
                  type="button"
                  class="secondary-button"
                  @click=${(): void => deps.views.renameAccount(account)}
                >
                  Rename
                </button>
                <button
                  type="button"
                  class="secondary-button"
                  @click=${(): void =>
                    deps.views.changeAccount(
                      { id: account.id, isHidden: !account.isHidden },
                      account.isHidden
                        ? 'Account unhidden.'
                        : 'Account hidden.',
                    )}
                >
                  ${account.isHidden ? 'Unhide' : 'Hide'}
                </button>
                <button
                  type="button"
                  class="secondary-button"
                  @click=${(): void =>
                    deps.views.changeAccount(
                      { id: account.id, isArchived: !account.isArchived },
                      account.isArchived
                        ? 'Account unarchived.'
                        : 'Account archived.',
                    )}
                >
                  ${account.isArchived ? 'Unarchive' : 'Archive'}
                </button>`
        }
      </div>
    </li>`;
  }

  /**
   * Render the account cards, count, and projected net worth.
   * Input: accounts to show (defaults to the full in-memory list). Output: DOM.
   */
  function renderAccounts(accounts: Account[] = state.allAccounts): void {
    const visible: Account[] =
      dom.showHidden.checked &&
      dom.showArchived.checked &&
      dom.showAdmin.checked
        ? accounts
        : accounts.filter((account: Account): boolean => {
            if (!dom.showHidden.checked && account.isHidden) return false;
            else if (!dom.showArchived.checked && account.isArchived)
              return false;
            else if (!dom.showAdmin.checked && isAdmin(account)) return false;
            else return true;
          });

    dom.accountCount.textContent = `${visible.length} account${visible.length === 1 ? '' : 's'}`;

    // Net worth uses all accounts, not just the currently visible ones.
    dom.netWorthText.textContent = `Net worth (projected): ${formatCents(
      netWorth(
        accounts.map((account) => ({
          type: account.type,
          balanceCents: account.projectedBalanceCents,
        })),
      ),
    )}`;

    if (visible.length === 0) {
      render(
        html`<li class="empty-state">
          ${
            state.allAccounts.length === 0
              ? 'No accounts yet. Add one to get started.'
              : 'No accounts match the current filters.'
          }
        </li>`,
        dom.accountList,
      );
      return;
    }

    render(html`${visible.map(accountItem)}`, dom.accountList);
  }

  /**
   * Fetch accounts, then refresh every view that depends on them.
   * Inputs: none. Output: resolves when the fetch and renders finish.
   */
  async function refreshAccounts(): Promise<void> {
    state.allAccounts = await deps.database.getAccounts();
    renderAccounts();
    deps.views.renderNavAccountGroups();
    deps.views.renderSelectedAccount();
    deps.views.fillAccountSelects();
  }

  dom.showArchived.addEventListener('change', (): void => {
    renderAccounts();
  });
  dom.showHidden.addEventListener('change', (): void => {
    renderAccounts();
  });
  dom.showAdmin.addEventListener('change', (): void => {
    renderAccounts();
  });

  return { isAccountSubtype, renderAccounts, refreshAccounts };
}
