/**
 * Transaction dialog: open in add/edit mode and submit the form. Inputs: form
 * fields, in-memory categories, and the editing id. Outputs: DB writes and
 * refreshed account/transaction/party/category views. Depends on money parsing
 * and shared view handles for select filling.
 */

import type { TransactionSummary } from '../db/types';
import * as dom from './dom';
import { formatAmountFromDigits, todayLocal } from './helpers';
import { state } from './state';
import { buildTransactionInput } from './transactionInput';
import type { ViewDeps, ViewHandles } from './types';

/** The dialog part of the shared view handle object. */
export type TransactionFormView = Pick<
  ViewHandles,
  'openEditTransactionDialog'
>;

/**
 * Wire the transaction dialog and its form.
 * Input: shared UI dependencies. Output: open-edit handle.
 */
export function setupTransactionForm(deps: ViewDeps): TransactionFormView {
  /**
   * Populate the dialog from an existing transaction and open it.
   * Input: transaction summary. Output: none; dialog fields and modal change.
   */
  function openEditTransactionDialog(transaction: TransactionSummary): void {
    state.editingTransactionId = transaction.id;
    dom.addTransactionTitle.textContent = 'Edit Transaction';
    dom.addTransactionButton.textContent = 'Save Changes';
    dom.transactionForm.reset();
    dom.transactionKindSelect.value = transaction.kind;
    if (transaction.kind === 'expense' || transaction.kind === 'income') {
      deps.views.fillCategorySelect(transaction.kind);
    }
    dom.transactionAccountSelect.value = transaction.accountId;
    if (
      transaction.kind === 'transfer' &&
      transaction.transferAccountId !== null
    ) {
      dom.transactionToAccountSelect.value = transaction.transferAccountId;
    }
    dom.transactionDateInput.value = transaction.occurredOn;
    dom.transactionAmountInput.value = (transaction.amountCents / 100).toFixed(
      2,
    );
    dom.transactionStatusSelect.value = transaction.status;
    dom.transactionMemoInput.value = transaction.memo ?? '';
    if (transaction.kind === 'expense' || transaction.kind === 'income') {
      if (transaction.partyName !== null) {
        dom.transactionPartySelect.value = `name:${transaction.partyName}`;
      }
      dom.transactionPartyNewNameInput.value = '';
      if (transaction.categoryName !== null) {
        dom.transactionCategorySelect.value = `name:${transaction.categoryName}`;
      } else {
        const def = state.allCategories.find(
          (c): boolean => c.kind === transaction.kind && c.isDefault,
        );
        if (def !== undefined) {
          dom.transactionCategorySelect.value = `name:${def.name}`;
        }
      }
      dom.transactionCategoryNewNameInput.value = '';
    }
    deps.views.syncTransactionFields();
    dom.transactionDialog.showModal();
  }

  dom.newTransactionButton.addEventListener('click', (): void => {
    if (state.selectedAccountId === null) return;
    state.editingTransactionId = null;
    dom.addTransactionTitle.textContent = 'Add Transaction';
    dom.addTransactionButton.textContent = 'Add Transaction';
    dom.transactionForm.reset();
    dom.transactionDateInput.value = todayLocal();
    dom.transactionStatusSelect.value = 'planned';
    dom.transactionKindSelect.value = 'expense';
    deps.views.fillCategorySelect('expense');
    dom.transactionAccountSelect.value = state.selectedAccountId;
    deps.views.syncTransactionFields();
    dom.transactionDialog.showModal();
  });

  dom.closeTransactionDialogButton.addEventListener('click', (): void => {
    dom.transactionDialog.close();
  });

  dom.transactionAmountInput.addEventListener('input', (): void => {
    const digits = dom.transactionAmountInput.value.replace(/\D/g, '');
    if (digits === '') {
      dom.transactionAmountInput.value = '';
      return;
    }
    dom.transactionAmountInput.value = formatAmountFromDigits(digits);
  });

  dom.transactionForm.addEventListener('submit', (event: SubmitEvent): void => {
    event.preventDefault();

    void deps.actions.runAction(
      async (): Promise<void> => {
        const input = buildTransactionInput({
          kind: dom.transactionKindSelect.value,
          amount: dom.transactionAmountInput.value,
          date: dom.transactionDateInput.value,
          status: dom.transactionStatusSelect.value,
          memo: dom.transactionMemoInput.value,
          accountId: dom.transactionAccountSelect.value,
          transferAccountId: dom.transactionToAccountSelect.value,
          partyValue: dom.transactionPartySelect.value,
          partyNewName: dom.transactionPartyNewNameInput.value,
          categoryValue: dom.transactionCategorySelect.value,
          categoryNewName: dom.transactionCategoryNewNameInput.value,
        });

        if (state.editingTransactionId !== null) {
          await deps.database.updateTransaction({
            id: state.editingTransactionId,
            ...input,
          });
        } else {
          await deps.database.createTransaction(input);
        }
        dom.transactionDialog.close();
        state.editingTransactionId = null;
        await deps.views.refreshAccounts();
        await deps.views.refreshTransactions();
        await deps.views.refreshParties();
        await deps.views.refreshCategories();
      },
      state.editingTransactionId !== null
        ? 'Transaction updated successfully.'
        : 'Transaction created successfully.',
    );
  });

  return { openEditTransactionDialog };
}
