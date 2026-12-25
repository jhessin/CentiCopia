/**
 * DOM lookups for static elements in index.html and public/pages/*.html.
 * Input: none. Output: typed element references used by UI modules. Throws
 * early if markup is missing. Party page lookups live in partyDom.ts and are
 * re-exported here so existing imports keep one entry point.
 */

import { getElement } from './getElement';

export * from './partyDom';

export const form = getElement<HTMLFormElement>('#account-form');
export const nameInput = getElement<HTMLInputElement>('#account-name');
export const typeSelect = getElement<HTMLSelectElement>('#account-type');
export const balanceInput = getElement<HTMLInputElement>('#opening-balance');
export const dateInput = getElement<HTMLInputElement>('#opening-date');
export const addButton = getElement<HTMLButtonElement>('#add-button');
export const refreshButton = getElement<HTMLButtonElement>('#refresh-button');
export const showHidden = getElement<HTMLInputElement>('#show-inactive');
export const showArchived = getElement<HTMLInputElement>('#show-archived');
export const showAdmin = getElement<HTMLInputElement>('#show-admin');
export const accountList = getElement<HTMLUListElement>('#account-list');
export const accountCount = getElement<HTMLParagraphElement>('#account-count');
export const addAccountPanel = getElement<HTMLElement>(
  'section[aria-labelledby="add-title"]',
);
export const accountsPanel = getElement<HTMLElement>('#accounts-panel');
export const accountDetailPanel = getElement<HTMLElement>(
  '#account-detail-panel',
);
export const accountDetailTitle = getElement<HTMLHeadingElement>(
  '#account-detail-title',
);
export const accountDetailBalance = getElement<HTMLParagraphElement>(
  '#account-detail-balance',
);
export const accountTransactionCount = getElement<HTMLParagraphElement>(
  '#account-transaction-count',
);
export const accountTransactionList = getElement<HTMLUListElement>(
  '#account-transaction-list',
);
export const newTransactionButton = getElement<HTMLButtonElement>(
  '#new-transaction-button',
);
export const status = getElement<HTMLParagraphElement>('#status');
export const databaseInfo = getElement<HTMLElement>('#database-info');
export const netWorthText = getElement<HTMLParagraphElement>('#net-worth');
export const resetButton = getElement<HTMLButtonElement>('#reset-button');
export const transactionForm = getElement<HTMLFormElement>('#transaction-form');
export const transactionKindSelect =
  getElement<HTMLSelectElement>('#transaction-kind');
export const transactionAccountSelect = getElement<HTMLSelectElement>(
  '#transaction-account',
);
export const transactionToAccountSelect = getElement<HTMLSelectElement>(
  '#transaction-to-account',
);
export const transactionTransferRow = getElement<HTMLDivElement>(
  '#transaction-transfer-row',
);
export const transactionPartySelect =
  getElement<HTMLSelectElement>('#transaction-party');
export const transactionPartyNewNameInput = getElement<HTMLInputElement>(
  '#transaction-party-new-name',
);
export const transactionPartyRow = getElement<HTMLDivElement>(
  '#transaction-party-row',
);
export const transactionCategorySelect = getElement<HTMLSelectElement>(
  '#transaction-category',
);
export const transactionCategoryNewNameInput = getElement<HTMLInputElement>(
  '#transaction-category-new-name',
);
export const transactionCategoryRow = getElement<HTMLDivElement>(
  '#transaction-category-row',
);
export const transactionAmountInput = getElement<HTMLInputElement>(
  '#transaction-amount',
);
export const transactionDateInput =
  getElement<HTMLInputElement>('#transaction-date');
export const transactionStatusSelect = getElement<HTMLSelectElement>(
  '#transaction-status',
);
export const transactionMemoInput =
  getElement<HTMLInputElement>('#transaction-memo');
export const addTransactionButton = getElement<HTMLButtonElement>(
  '#add-transaction-button',
);
export const addTransactionTitle = getElement<HTMLHeadingElement>(
  '#add-transaction-title',
);
export const transactionDialog = getElement<HTMLDialogElement>(
  '#transaction-dialog',
);
export const closeTransactionDialogButton = getElement<HTMLButtonElement>(
  '#close-transaction-dialog',
);
export const menuToggle = getElement<HTMLButtonElement>('#menu-toggle');
export const viewMenu = getElement<HTMLElement>('#view-menu');
export const themeToggle = getElement<HTMLButtonElement>('#theme-toggle');
export const exportButton = getElement<HTMLButtonElement>('#export-button');
export const exportStatus = getElement<HTMLElement>('#export-status');
export const importFileInput = getElement<HTMLInputElement>('#import-file');
export const importButton = getElement<HTMLButtonElement>('#import-button');
export const confirmImportButton = getElement<HTMLButtonElement>(
  '#confirm-import-button',
);
export const importStatus = getElement<HTMLElement>('#import-status');

export const navAccountGroups = getElement<HTMLElement>('#nav-account-groups');
export const categoryForm = getElement<HTMLFormElement>('#category-form');
export const categoryNameInput = getElement<HTMLInputElement>('#category-name');
export const categoryKindSelect =
  getElement<HTMLSelectElement>('#category-kind');
export const addCategoryButton = getElement<HTMLButtonElement>(
  '#add-category-button',
);
export const refreshCategoriesButton = getElement<HTMLButtonElement>(
  '#refresh-categories-button',
);
export const expenseCategoryList = getElement<HTMLUListElement>(
  '#expense-category-list',
);
export const incomeCategoryList = getElement<HTMLUListElement>(
  '#income-category-list',
);
export const categoryCount =
  getElement<HTMLParagraphElement>('#category-count');
export const categoryEditorPanel = getElement<HTMLElement>(
  '#category-editor-panel',
);
export const categoryEditorName = getElement<HTMLParagraphElement>(
  '#category-editor-name',
);
export const categoryEditForm = getElement<HTMLFormElement>(
  '#category-edit-form',
);
export const editCategoryNameInput = getElement<HTMLInputElement>(
  '#edit-category-name',
);
export const saveCategoryButton = getElement<HTMLButtonElement>(
  '#save-category-button',
);
export const cancelCategoryEditButton = getElement<HTMLButtonElement>(
  '#cancel-category-edit',
);
