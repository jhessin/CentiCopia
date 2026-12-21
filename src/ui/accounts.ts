/**
 * Account list rendering. Inputs: state.allAccounts and the filter checkboxes.
 * Outputs: account cards, account count, and projected net worth in the static
 * DOM. Depends on ledger/money helpers, shared state, and small UI helpers.
 */

import { netWorth } from '../core/ledger';
import { formatCents } from '../core/money';
import type { Account, AccountSubtype } from '../db/types';
import * as dom from './dom';
import { formatAccountType, makeActionButton } from './helpers';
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
    dom.accountList.replaceChildren();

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
      const empty = document.createElement('li');
      empty.className = 'empty-state';
      empty.textContent =
        state.allAccounts.length === 0
          ? 'No accounts yet. Add one to get started.'
          : 'No accounts match the current filters.';
      dom.accountList.append(empty);
      return;
    }

    for (const account of visible) {
      const item = document.createElement('li');
      item.className = 'account-item';

      const details = document.createElement('div');
      details.className = 'account-details';
      const name = document.createElement('strong');
      name.textContent = account.name;
      const subtype = document.createElement('span');
      subtype.textContent = formatAccountType(account.subtype);
      const id = document.createElement('small');
      id.textContent = account.id;
      id.title = 'Account ID';
      details.append(name, subtype, id);

      const badge = document.createElement('span');
      badge.className = 'account-badge';
      badge.textContent = account.type;

      if (account.isHidden || account.isArchived || isAdmin(account)) {
        item.classList.add('is-inactive');
      }

      const actions: HTMLDivElement = document.createElement('div');
      actions.className = 'account-actions';
      if (!isAdmin(account)) {
        actions.append(
          makeActionButton('Rename', (): void =>
            deps.views.renameAccount(account),
          ),
          makeActionButton(account.isHidden ? 'Unhide' : 'Hide', (): void =>
            deps.views.changeAccount(
              { id: account.id, isHidden: !account.isHidden },
              account.isHidden ? 'Account unhidden.' : 'Account hidden.',
            ),
          ),
          makeActionButton(
            account.isArchived ? 'Unarchive' : 'Archive',
            (): void =>
              deps.views.changeAccount(
                { id: account.id, isArchived: !account.isArchived },
                account.isArchived
                  ? 'Account unarchived.'
                  : 'Account archived.',
              ),
          ),
        );
      } else {
        actions.append('Admin accounts cannot be modified.');
      }

      const balance = document.createElement('span');
      balance.className = 'account-balance';
      const cleared = formatCents(account.clearedBalanceCents);
      const projected = formatCents(account.projectedBalanceCents);
      balance.textContent =
        account.type === 'liability'
          ? `${cleared} cleared · ${projected} projected owed`
          : `${cleared} cleared · ${projected} projected`;

      item.append(details, balance, badge, actions);
      dom.accountList.append(item);
    }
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
