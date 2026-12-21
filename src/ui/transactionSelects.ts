/**
 * Transaction dialog select filling and field visibility. Inputs: in-memory
 * accounts, parties, and categories plus the current kind choice. Outputs:
 * option lists and hidden flags in the dialog DOM. No DB writes.
 */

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
   * Add one plain option to a select.
   * Inputs: select, raw value, visible label. Output: none; DOM changed.
   */
  function addControlOption(
    select: HTMLSelectElement,
    value: string,
    label: string,
  ): void {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    select.append(option);
  }

  /**
   * Add one name-prefixed option per party name.
   * Inputs: select and names. Output: none; DOM changed.
   */
  function addNamedOptions(
    select: HTMLSelectElement,
    names: readonly string[],
  ): void {
    for (const name of names) {
      addControlOption(select, `name:${name}`, name);
    }
  }

  /**
   * Fill both account selects with usable asset/liability accounts.
   * Inputs: state.allAccounts. Output: none; both selects are replaced.
   */
  function fillAccountSelects(): void {
    dom.transactionAccountSelect.replaceChildren();
    dom.transactionToAccountSelect.replaceChildren();

    for (const account of state.allAccounts) {
      if (isAdmin(account) || account.isArchived || account.isHidden) continue;

      for (const select of [
        dom.transactionAccountSelect,
        dom.transactionToAccountSelect,
      ]) {
        const option = document.createElement('option');
        option.value = account.id;
        option.textContent = account.name;
        select.append(option);
      }
    }
  }

  /**
   * Fill the party select with a New option and known party names.
   * Inputs: state.allParties. Output: none; the select is replaced.
   */
  function fillPartySelect(): void {
    dom.transactionPartySelect.replaceChildren();
    addControlOption(dom.transactionPartySelect, 'new', 'New party...');
    addNamedOptions(
      dom.transactionPartySelect,
      state.allParties.map((party: Party): string => party.name),
    );
  }

  /**
   * Fill the category select for one kind with a New option and names.
   * Inputs: kind and state.allCategories. Output: none; select replaced.
   */
  function fillCategorySelect(kind: CategoryKind): void {
    dom.transactionCategorySelect.replaceChildren();
    addControlOption(dom.transactionCategorySelect, 'new', 'New category...');
    for (const category of state.allCategories.filter(
      (c: Category): boolean => c.kind === kind,
    )) {
      const option = document.createElement('option');
      option.value = `name:${category.name}`;
      option.textContent = category.isDefault
        ? `${category.name} (default)`
        : category.name;
      dom.transactionCategorySelect.append(option);
    }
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
