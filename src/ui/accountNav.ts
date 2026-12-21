/**
 * Sidebar account navigation. Inputs: state.allAccounts and the selected id.
 * Outputs: grouped account buttons in the nav container. Depends on the shared
 * account-type list and the selectAccount view handle.
 */

import type { Account } from '../db/types';
import { accountTypes, isAdmin } from './accounts';
import * as dom from './dom';
import { state } from './state';
import type { ViewDeps, ViewHandles } from './types';

/** The sidebar part of the shared view handle object. */
export type AccountNavView = Pick<ViewHandles, 'renderNavAccountGroups'>;

/**
 * Split a subtype key into a readable sidebar label.
 * Input: key such as gift_card. Output: Gift Card.
 */
function subtypeLabel(subtype: string): string {
  const words: string[] = subtype.split('_');
  return words.map((word) => word[0].toUpperCase() + word.slice(1)).join(' ');
}

/**
 * Find sidebar accounts of one subtype that are not filtered out.
 * Input: subtype key. Output: matching accounts.
 */
function navAccountsFor(subtype: string): Account[] {
  return state.allAccounts.filter(
    (account: Account): boolean =>
      account.subtype === subtype &&
      !account.isHidden &&
      !account.isArchived &&
      !isAdmin(account),
  );
}

/**
 * Wire sidebar rendering. Input: shared UI dependencies.
 * Output: render handle (no event listeners; clicks are template callbacks).
 */
export function setupAccountNav(deps: ViewDeps): AccountNavView {
  /**
   * Render the sidebar groups and their account buttons.
   * Inputs: current accounts and selection. Output: DOM.
   */
  function renderNavAccountGroups(): void {
    dom.navAccountGroups.replaceChildren();

    for (const subtype of accountTypes) {
      const matches: Account[] = navAccountsFor(subtype);
      if (matches.length === 0) continue;
      const group = document.createElement('details');
      group.className = 'nav-group';
      const summary = document.createElement('summary');
      summary.textContent = subtypeLabel(subtype);
      group.append(summary);
      for (const account of matches) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'nav-account';
        row.classList.toggle(
          'is-active',
          account.id === state.selectedAccountId,
        );
        row.textContent = account.name;
        row.addEventListener('click', (): void =>
          deps.views.selectAccount(account.id),
        );
        group.append(row);
      }
      dom.navAccountGroups.append(group);
    }
  }

  return { renderNavAccountGroups };
}
