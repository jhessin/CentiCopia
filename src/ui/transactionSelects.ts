/**
 * Transaction dialog select filling and field visibility. Inputs: in-memory
 * accounts, parties, and categories plus the current kind choice. Outputs:
 * option lists and hidden flags in the dialog DOM. No DB writes.
 */

import { html, render } from 'lit-html';
import type { Category, CategoryKind, Party } from '../db/types';
import { isAdmin } from './accounts';
import * as dom from './dom';
import { state } from './state';
import type { ViewDeps, ViewHandles } from './types';

/** The select-filling part of the shared view handle object. */
export type TransactionSelectsView = Pick<
  ViewHandles,
  | 'fillAccountSelects'
  | 'fillPartySelect'
  | 'fillCategorySelect'
  | 'syncTransactionFields'
>;

/**
 * Wire select filling and kind-change listeners.
 * Input: shared UI dependencies. Output: fill/sync handles.
 */
export function setupTransactionSelects(
  deps: ViewDeps,
): TransactionSelectsView {
  /**
   * Fill both account selects with usable asset/liability accounts.
   * Inputs: state.allAccounts. Output: none; both selects are replaced.
   */
  function fillAccountSelects(): void {
    const options = state.allAccounts
      .filter(
        (account): boolean =>
          !isAdmin(account) && !account.isArchived && !account.isHidden,
      )
      .map(
        (account) =>
          html`<option .value=${account.id}>${account.name}</option>`,
      );

    render(html`${options}`, dom.transactionAccountSelect);
    render(html`${options}`, dom.transactionToAccountSelect);
  }

  /**
   * Fill the party select with a New option and known party names.
   * Inputs: state.allParties. Output: none; the select is replaced.
   */
  function fillPartySelect(): void {
    render(
      html`<option value="new">New party...</option>
        ${state.allParties.map(
          (party: Party) =>
            html`<option .value=${`name:${party.name}`}>${party.name}</option>`,
        )}`,
      dom.transactionPartySelect,
    );
  }

  /**
   * Fill the category select for one kind with a New option and names.
   * Inputs: kind and state.allCategories. Output: none; select replaced.
   */
  function fillCategorySelect(kind: CategoryKind): void {
    render(
      html`<option value="new">New category...</option>
        ${state.allCategories
          .filter((category: Category): boolean => category.kind === kind)
          .map(
            (category: Category) =>
              html`<option .value=${`name:${category.name}`}>
                ${
                  category.isDefault
                    ? `${category.name} (default)`
                    : category.name
                }
              </option>`,
          )}`,
      dom.transactionCategorySelect,
    );
  }

  /**
   * Show the new-name input only when its select is on New.
   * Inputs: current select values. Output: none; hidden flags updated.
   */
  function syncNewNameInputs(): void {
    dom.transactionPartyNewNameInput.hidden =
      dom.transactionPartySelect.value !== 'new';
    dom.transactionCategoryNewNameInput.hidden =
      dom.transactionCategorySelect.value !== 'new';
  }

  /**
   * Show transfer fields or party/category fields for the chosen kind.
   * Inputs: current kind select. Output: none; row hidden flags updated.
   */
  function syncTransactionFields(): void {
    const kind: string = dom.transactionKindSelect.value;
    const isTransfer: boolean = kind === 'transfer';
    dom.transactionTransferRow.hidden = !isTransfer;
    dom.transactionPartyRow.hidden = isTransfer;
    dom.transactionCategoryRow.hidden = isTransfer;
    syncNewNameInputs();
  }

  /**
   * Refill categories and sync rows when the transaction kind changes.
   * Inputs: event ignored; current kind select. Output: none.
   */
  function onKindChange(): void {
    const kind: string = dom.transactionKindSelect.value;
    if (kind === 'expense' || kind === 'income') fillCategorySelect(kind);
    syncTransactionFields();
  }

  dom.transactionKindSelect.addEventListener('change', onKindChange);
  dom.transactionPartySelect.addEventListener('change', syncNewNameInputs);
  dom.transactionCategorySelect.addEventListener('change', syncNewNameInputs);

  return {
    fillAccountSelects,
    fillPartySelect,
    fillCategorySelect,
    syncTransactionFields,
  };
}
