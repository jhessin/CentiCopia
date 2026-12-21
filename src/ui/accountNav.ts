/**
 * Sidebar account navigation. Inputs: state.allAccounts and the selected id.
 * Outputs: grouped account buttons in the nav container. Depends on the shared
 * account-type list and the selectAccount view handle.
 */

import { html, nothing, render } from 'lit-html';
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
 * Output: render handle; clicks are handled by template callbacks.
 */
export function setupAccountNav(deps: ViewDeps): AccountNavView {
  /**
   * Render the sidebar groups and their account buttons.
   * Inputs: current accounts and selection. Output: DOM.
   */
  function renderNavAccountGroups(): void {
    render(
      html`${Array.from(accountTypes, (subtype: string) => {
        const matches: Account[] = navAccountsFor(subtype);
        if (matches.length === 0) return nothing;

        return html`<details class="nav-group">
          <summary>${subtypeLabel(subtype)}</summary>
          ${matches.map(
            (account: Account) =>
              html`<button
                type="button"
                class="nav-account${
                  account.id === state.selectedAccountId ? ' is-active' : ''
                }"
                @click=${(): void => deps.views.selectAccount(account.id)}
              >
                ${account.name}
              </button>`,
          )}
        </details>`;
      })}`,
      dom.navAccountGroups,
    );
  }

  return { renderNavAccountGroups };
}
