/**
 * Add-account form and account-name/visibility actions. Inputs: form fields and
 * the shared account list. Outputs: DB writes through the client and refreshed
 * account views. Depends on money parsing and shared name matching.
 */

import { parseCents } from '../core/money';
import { findExactName, findNearName } from '../core/names';
import type { Account, UpdateAccountInput } from '../db/types';
import * as dom from './dom';
import { todayLocal } from './helpers';
import { state } from './state';
import type { ViewDeps, ViewHandles } from './types';

/** Handles exposed by the account form view. */
export interface AccountFormView {
  resetForm(): void;
  changeAccount(input: UpdateAccountInput, message: string): void;
  renameAccount(account: Account): void;
}

/**
 * Wire the add-account form and its refresh button.
 * Input: shared UI dependencies. Output: reset and account-change handles.
 */
export function setupAccountForm(
  deps: ViewDeps,
): Pick<AccountFormView, keyof AccountFormView> {
  /**
   * Clear the add-account form and restore today's opening date.
   * Inputs: none. Output: none. Side effect: resets DOM form controls.
   */
  function resetForm(): void {
    dom.form.reset();
    dom.dateInput.value = todayLocal();
  }

  /**
   * Apply a small account change, then refresh the account list.
   * Inputs: update payload and success message. Output: none.
   */
  function changeAccount(input: UpdateAccountInput, message: string): void {
    void deps.actions.runAction(async (): Promise<void> => {
      await deps.database.updateAccount(input);
      await deps.views.refreshAccounts();
    }, message);
  }

  /**
   * Rename an account using a prompt, then apply the change.
   * Input: account to rename. Output: none; cancelled prompts do nothing.
   */
  function renameAccount(account: Account): void {
    // TODO: replace prompt() with an inline editor later.
    const next: string | null = window.prompt('New account name', account.name);
    if (next === null) return;
    changeAccount({ id: account.id, name: next }, 'Account renamed.');
  }

  dom.form.addEventListener('submit', (event: SubmitEvent): void => {
    event.preventDefault();

    const name: string = dom.nameInput.value.trim();
    const existingNames: string[] = state.allAccounts.map(
      (account: Account): string => account.name,
    );
    const exact: string | undefined = findExactName(existingNames, name);
    if (exact !== undefined) {
      deps.actions.setStatus(
        `An account named "${exact}" already exists.`,
        'error',
      );
      return;
    }

    const near: string | undefined = findNearName(existingNames, name);
    if (near !== undefined) {
      const message: string = `An account named "${near}" already exists. Create "${name}" anyway?`;
      if (!window.confirm(message)) {
        deps.actions.setStatus('Account creation cancelled.');
        return;
      }
    }

    void deps.actions.runAction(async (): Promise<void> => {
      const subtype: string = dom.typeSelect.value;
      const balanceText: string = dom.balanceInput.value.trim();
      const openingBalanceCents: number | null =
        balanceText === '' ? 0 : parseCents(balanceText);

      if (openingBalanceCents === null) {
        throw new Error('Opening balance must be an amount like 500.00.');
      }
      if (name.length === 0) {
        throw new Error('Please enter an account name.');
      }
      if (!deps.views.isAccountSubtype(subtype)) {
        throw new Error('Invalid account type.');
      }

      await deps.database.createAccount({
        name,
        subtype,
        openingBalanceCents,
        openingDate: dom.dateInput.value,
      });

      await deps.views.refreshAccounts();
      resetForm();
    }, 'Account created successfully.');
  });

  dom.refreshButton.addEventListener('click', (): void => {
    void deps.actions.runAction(
      deps.views.refreshAccounts,
      'Accounts refreshed successfully.',
    );
  });

  return { resetForm, changeAccount, renameAccount };
}
