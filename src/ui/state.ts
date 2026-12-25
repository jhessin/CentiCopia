/**
 * Shared app state plus the busy/status actions that coordinate views.
 * Inputs: data from the DB and UI selection/editing flags. Outputs: one
 * in-memory snapshot read by every view. Depends on dom.ts and UI types.
 */

import type { Account, Category, Party, TransactionSummary } from '../db/types';
import * as dom from './dom';
import type { StatusKind, UiActions } from './types';

/** Mutable in-memory copy of DB data and current UI selections. */
export const state = {
  allAccounts: [] as Account[],
  allParties: [] as Party[],
  allCategories: [] as Category[],
  allTransactions: [] as TransactionSummary[],
  selectedAccountId: null as string | null,
  editingCategory: null as Category | null,
  editingPartyId: null as string | null,
  editingPartyAliases: [] as string[],
  editingTransactionId: null as string | null,
  pendingImport: null as Record<string, unknown> | null,
  busy: true,
};

/**
 * Create the three shared actions once, during bootstrap.
 * Output: UiActions with busy, status, guarded-action, and CSV-busy hooks.
 * Side effects: setBusy changes disabled flags across the static DOM.
 */
export function createActions(): UiActions {
  let csvSetBusy: (value: boolean) => void = (): void => {};
  const busyListeners: ((value: boolean) => void)[] = [];

  /**
   * Enable or disable every control while an async action is running.
   * Input: boolean busy flag. Output: none. Side effects: DOM disabled flags.
   */
  function setBusy(value: boolean): void {
    state.busy = value;

    dom.addButton.disabled = value;
    dom.refreshButton.disabled = value;
    dom.nameInput.disabled = value;
    dom.typeSelect.disabled = value;
    dom.balanceInput.disabled = value;
    dom.dateInput.disabled = value;
    dom.showAdmin.disabled = value;
    dom.showArchived.disabled = value;
    dom.showHidden.disabled = value;
    dom.resetButton.disabled = value;
    dom.exportButton.disabled = value;
    dom.importButton.disabled = value;
    dom.confirmImportButton.disabled = value || state.pendingImport === null;
    dom.importFileInput.disabled = value;
    csvSetBusy(value);
    dom.addTransactionButton.disabled = value;
    dom.newTransactionButton.disabled =
      value || state.selectedAccountId === null;

    dom.transactionKindSelect.disabled = value;
    dom.transactionAccountSelect.disabled = value;
    dom.transactionToAccountSelect.disabled = value;
    dom.transactionPartySelect.disabled = value;
    dom.transactionPartyNewNameInput.disabled = value;
    dom.transactionCategorySelect.disabled = value;
    dom.transactionCategoryNewNameInput.disabled = value;
    dom.transactionAmountInput.disabled = value;
    dom.transactionDateInput.disabled = value;
    dom.transactionStatusSelect.disabled = value;
    dom.transactionMemoInput.disabled = value;
    dom.addPartyButton.disabled = value;
    dom.refreshPartiesButton.disabled = value;
    dom.partyNameInput.disabled = value;
    dom.editPartyNameInput.disabled = value;
    dom.editPartyPhoneInput.disabled = value;
    dom.editPartyEmailInput.disabled = value;
    dom.editPartyAddressLine1Input.disabled = value;
    dom.editPartyAddressLine2Input.disabled = value;
    dom.editPartyCityInput.disabled = value;
    dom.editPartyStateInput.disabled = value;
    dom.editPartyZipInput.disabled = value;
    dom.editPartyAliasInput.disabled = value;
    dom.addPartyAliasButton.disabled =
      value || dom.editPartyAliasInput.value.trim().length === 0;
    dom.savePartyButton.disabled = value;
    dom.mergeKeepPartySelect.disabled = value;
    dom.mergeRemoveFilterInput.disabled = value;
    for (const input of Array.from(
      dom.mergeRemoveOptions.querySelectorAll<HTMLInputElement>('input'),
    )) {
      input.disabled = value;
    }
    dom.splitSourcePartySelect.disabled = value;
    dom.splitNewNameInput.disabled = value;
    dom.cancelPartyEditButton.disabled = value;
    dom.addCategoryButton.disabled = value;
    dom.refreshCategoriesButton.disabled = value;
    dom.categoryNameInput.disabled = value;
    dom.categoryKindSelect.disabled = value;
    dom.editCategoryNameInput.disabled = value;
    dom.saveCategoryButton.disabled = value;
    dom.cancelCategoryEditButton.disabled = value;
    for (const listener of busyListeners) listener(value);
  }

  /**
   * Show one message in the global status line.
   * Inputs: message and a success/error/neutral style. Output: none.
   * Side effect: updates status text and its data-state attribute.
   */
  function setStatus(message: string, kind: StatusKind = 'neutral'): void {
    dom.status.textContent = message;
    dom.status.dataset.state = kind;
  }

  /**
   * Run one DB action with busy-state protection and status reporting.
   * Inputs: async action and its success message. Output: resolves when done.
   * Side effects: status line and control disabled flags.
   */
  async function runAction(
    action: () => Promise<void>,
    successMessage: string,
  ): Promise<void> {
    if (state.busy) return;

    setBusy(true);
    setStatus('Working...');

    try {
      await action();
      setStatus(successMessage, 'success');
    } catch (error: unknown) {
      setStatus(
        error instanceof Error ? error.message : String(error),
        'error',
      );
    } finally {
      setBusy(false);
    }
  }

  /**
   * Register the CSV screen's busy reporter after that view is created.
   * Input: reporter function. Output: none. Side effect: replaces the hook
   * that setBusy calls.
   */
  function setCsvBusy(reporter: (value: boolean) => void): void {
    csvSetBusy = reporter;
  }

  /**
   * Register a view hook that syncs extra controls when busy state changes.
   * Input: listener function. Output: none. Side effects: stores the listener.
   */
  function onBusyChange(listener: (value: boolean) => void): void {
    busyListeners.push(listener);
  }

  return { setBusy, setStatus, runAction, setCsvBusy, onBusyChange };
}
