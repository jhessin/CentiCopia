import './styles/main.css';

import { netWorth } from './core/ledger';
import { formatCents, parseCents } from './core/money';
import { findExactName, findNearName } from './core/names';
import { DatabaseClient } from './db/client';
import type {
  Account,
  AccountSubtype,
  Party,
  UpdateAccountInput,
  Category,
  CategoryKind,
  CreateTransactionInput,
  TransactionSummary,
} from './db/types';

const database = new DatabaseClient();

function getThemeCookie(): 'dark' | 'light' | null {
  const match = document.cookie.match(/(?:^|; )theme=(dark|light)/);
  return match ? (match[1] as 'dark' | 'light') : null;
}
function setThemeCookie(theme: 'dark' | 'light'): void {
  document.cookie = `theme=${theme}; path=/; max-age=31536000; samesite=lax`;
}
function applyTheme(theme: 'dark' | 'light'): void {
  document.documentElement.dataset.theme = theme;
  const btn = document.getElementById(
    'theme-toggle',
  ) as HTMLButtonElement | null;
  if (btn) {
    btn.setAttribute('aria-checked', theme === 'dark' ? 'true' : 'false');
    btn.setAttribute(
      'aria-label',
      theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
    );
  }
}
function initTheme(): void {
  const saved = getThemeCookie();
  applyTheme(saved === 'dark' ? 'dark' : 'light');
}
initTheme();

const accountTypes: ReadonlySet<string> = new Set<AccountSubtype>([
  'checking',
  'savings',
  'cash',
  'gift_card',
  'credit_card',
  'loan',
  'other',
]);

function subtypeLabel(subtype: string): string {
  const words: string[] = subtype.split('_');
  return words.map((word) => word[0].toUpperCase() + word.slice(1)).join(' ');
}

function navAccountsFor(subtype: string): Account[] {
  return allAccounts.filter(
    (account: Account): boolean =>
      account.subtype === subtype &&
      !account.isHidden &&
      !account.isArchived &&
      !isAdmin(account),
  );
}

const form = getElement<HTMLFormElement>('#account-form');
const nameInput = getElement<HTMLInputElement>('#account-name');
const typeSelect = getElement<HTMLSelectElement>('#account-type');
const balanceInput = getElement<HTMLInputElement>('#opening-balance');
const dateInput = getElement<HTMLInputElement>('#opening-date');
const addButton = getElement<HTMLButtonElement>('#add-button');
const refreshButton = getElement<HTMLButtonElement>('#refresh-button');
const showHidden = getElement<HTMLInputElement>('#show-inactive');
const showArchived = getElement<HTMLInputElement>('#show-archived');
const showAdmin = getElement<HTMLInputElement>('#show-admin');
const accountList = getElement<HTMLUListElement>('#account-list');
const accountCount = getElement<HTMLParagraphElement>('#account-count');
const addAccountPanel = getElement<HTMLElement>(
  'section[aria-labelledby="add-title"]',
);
const accountsPanel = getElement<HTMLElement>('#accounts-panel');
const accountDetailPanel = getElement<HTMLElement>('#account-detail-panel');
const accountDetailTitle = getElement<HTMLHeadingElement>(
  '#account-detail-title',
);
const accountDetailBalance = getElement<HTMLParagraphElement>(
  '#account-detail-balance',
);
const accountTransactionCount = getElement<HTMLParagraphElement>(
  '#account-transaction-count',
);
const accountTransactionList = getElement<HTMLUListElement>(
  '#account-transaction-list',
);
const newTransactionButton = getElement<HTMLButtonElement>(
  '#new-transaction-button',
);
const status = getElement<HTMLParagraphElement>('#status');
const databaseInfo = getElement<HTMLElement>('#database-info');
const netWorthText = getElement<HTMLParagraphElement>('#net-worth');
const resetButton = getElement<HTMLButtonElement>('#reset-button');
const transactionForm = getElement<HTMLFormElement>('#transaction-form');
const transactionKindSelect =
  getElement<HTMLSelectElement>('#transaction-kind');
const transactionAccountSelect = getElement<HTMLSelectElement>(
  '#transaction-account',
);
const transactionToAccountSelect = getElement<HTMLSelectElement>(
  '#transaction-to-account',
);
const transactionTransferRow = getElement<HTMLDivElement>(
  '#transaction-transfer-row',
);
const transactionPartySelect =
  getElement<HTMLSelectElement>('#transaction-party');
const transactionPartyNewNameInput = getElement<HTMLInputElement>(
  '#transaction-party-new-name',
);
const transactionPartyRow = getElement<HTMLDivElement>(
  '#transaction-party-row',
);
const transactionCategorySelect = getElement<HTMLSelectElement>(
  '#transaction-category',
);
const transactionCategoryNewNameInput = getElement<HTMLInputElement>(
  '#transaction-category-new-name',
);
const transactionCategoryRow = getElement<HTMLDivElement>(
  '#transaction-category-row',
);
const transactionAmountInput = getElement<HTMLInputElement>(
  '#transaction-amount',
);
const transactionDateInput = getElement<HTMLInputElement>('#transaction-date');
const transactionStatusSelect = getElement<HTMLSelectElement>(
  '#transaction-status',
);
const transactionMemoInput = getElement<HTMLInputElement>('#transaction-memo');
const addTransactionButton = getElement<HTMLButtonElement>(
  '#add-transaction-button',
);
const addTransactionTitle = getElement<HTMLHeadingElement>(
  '#add-transaction-title',
);
const transactionDialog = getElement<HTMLDialogElement>('#transaction-dialog');
const closeTransactionDialogButton = getElement<HTMLButtonElement>(
  '#close-transaction-dialog',
);
const partyForm = getElement<HTMLFormElement>('#party-form');
const partyNameInput = getElement<HTMLInputElement>('#party-name');
const addPartyButton = getElement<HTMLButtonElement>('#add-party-button');
const refreshPartiesButton = getElement<HTMLButtonElement>(
  '#refresh-parties-button',
);
const partyList = getElement<HTMLUListElement>('#party-list');
const partyCount = getElement<HTMLParagraphElement>('#party-count');
const partyEditorPanel = getElement<HTMLElement>('#party-editor-panel');
const partyEditorName = getElement<HTMLParagraphElement>('#party-editor-name');
const partyEditForm = getElement<HTMLFormElement>('#party-edit-form');
const editPartyNameInput = getElement<HTMLInputElement>('#edit-party-name');
const editPartyPhoneInput = getElement<HTMLInputElement>('#edit-party-phone');
const editPartyEmailInput = getElement<HTMLInputElement>('#edit-party-email');
const editPartyAddressLine1Input = getElement<HTMLInputElement>(
  '#edit-party-address-line1',
);
const editPartyAddressLine2Input = getElement<HTMLInputElement>(
  '#edit-party-address-line2',
);
const editPartyCityInput = getElement<HTMLInputElement>('#edit-party-city');
const editPartyStateInput = getElement<HTMLInputElement>('#edit-party-state');
const editPartyZipInput = getElement<HTMLInputElement>('#edit-party-zip');
const savePartyButton = getElement<HTMLButtonElement>('#save-party-button');
const cancelPartyEditButton =
  getElement<HTMLButtonElement>('#cancel-party-edit');
const menuToggle = getElement<HTMLButtonElement>('#menu-toggle');
const viewMenu = getElement<HTMLElement>('#view-menu');
const themeToggle = getElement<HTMLButtonElement>('#theme-toggle');
const exportButton = getElement<HTMLButtonElement>('#export-button');
const exportStatus = getElement<HTMLElement>('#export-status');
const importFileInput = getElement<HTMLInputElement>('#import-file');
const importButton = getElement<HTMLButtonElement>('#import-button');
const confirmImportButton = getElement<HTMLButtonElement>(
  '#confirm-import-button',
);
const importStatus = getElement<HTMLElement>('#import-status');
const csvImportFileInput = getElement<HTMLInputElement>('#csv-import-file');
const csvPreviewButton = getElement<HTMLButtonElement>('#csv-preview-button');
const csvImportMode = getElement<HTMLSelectElement>('#csv-import-mode');
const csvImportStatus = getElement<HTMLElement>('#csv-import-status');
const csvColumnPreview = getElement<HTMLElement>('#csv-column-preview');
const csvMappingArea = getElement<HTMLElement>('#csv-mapping-area');
const csvApplyPreviewButton = getElement<HTMLButtonElement>(
  '#csv-apply-preview-button',
);
const csvRowsPreview = getElement<HTMLElement>('#csv-rows-preview');
const csvAccountRenames = getElement<HTMLElement>('#csv-account-renames');
const csvTargetAccount = getElement<HTMLElement>('#csv-target-account');
let pendingImport: Record<string, unknown> | null = null;
let csvHeaders: string[] = [];
let csvDataLines: string[] = [];
const navAccountGroups = getElement<HTMLElement>('#nav-account-groups');
const categoryForm = getElement<HTMLFormElement>('#category-form');
const categoryNameInput = getElement<HTMLInputElement>('#category-name');
const categoryKindSelect = getElement<HTMLSelectElement>('#category-kind');
const addCategoryButton = getElement<HTMLButtonElement>('#add-category-button');
const refreshCategoriesButton = getElement<HTMLButtonElement>(
  '#refresh-categories-button',
);
const expenseCategoryList = getElement<HTMLUListElement>(
  '#expense-category-list',
);
const incomeCategoryList = getElement<HTMLUListElement>(
  '#income-category-list',
);
const categoryCount = getElement<HTMLParagraphElement>('#category-count');
const categoryEditorPanel = getElement<HTMLElement>('#category-editor-panel');
const categoryEditorName = getElement<HTMLParagraphElement>(
  '#category-editor-name',
);
const categoryEditForm = getElement<HTMLFormElement>('#category-edit-form');
const editCategoryNameInput = getElement<HTMLInputElement>(
  '#edit-category-name',
);
const saveCategoryButton = getElement<HTMLButtonElement>(
  '#save-category-button',
);
const cancelCategoryEditButton = getElement<HTMLButtonElement>(
  '#cancel-category-edit',
);

menuToggle.addEventListener('click', (): void => {
  const open: boolean = menuToggle.getAttribute('aria-expanded') === 'true';
  menuToggle.setAttribute('aria-expanded', String(!open));
  viewMenu.classList.toggle('is-open', !open);
});

themeToggle.addEventListener('click', (): void => {
  const current =
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  const next = current === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  setThemeCookie(next);
});

importFileInput.addEventListener('change', (): void => {
  pendingImport = null;
  confirmImportButton.disabled = true;
  importStatus.textContent = '';
});

function renderAccountRenameInputs(): void {
  csvAccountRenames.replaceChildren();
  const selects = Array.from(
    csvMappingArea.querySelectorAll<HTMLSelectElement>('select[data-col]'),
  );
  const accountIdx = selects.findIndex((s) => s.value === 'account');
  if (accountIdx < 0 || csvDataLines.length === 0) return;
  const values = new Set<string>();
  for (const line of csvDataLines) {
    const cols = line.split(',').map((c) => c.trim());
    const v = cols[accountIdx]?.trim();
    if (v) values.add(v);
  }
  if (values.size === 0) return;
  const title = document.createElement('div');
  title.textContent =
    'Rename account values from CSV (leave blank to keep as-is):';
  csvAccountRenames.append(title);
  for (const v of Array.from(values).sort()) {
    const row = document.createElement('div');
    row.style.marginTop = '0.25rem';
    const label = document.createElement('label');
    label.textContent = `${v} → `;
    const input = document.createElement('input');
    input.type = 'text';
    input.value = v;
    input.dataset.originalAccount = v;
    input.placeholder = 'Account name';
    label.append(input);
    row.append(label);
    csvAccountRenames.append(row);
  }
}

csvImportFileInput.addEventListener('change', (): void => {
  csvImportStatus.textContent = '';
  csvColumnPreview.replaceChildren();
  csvMappingArea.replaceChildren();
  csvMappingArea.hidden = true;
  csvRowsPreview.replaceChildren();
  csvAccountRenames.replaceChildren();
  csvTargetAccount.replaceChildren();
  csvApplyPreviewButton.disabled = true;
  csvHeaders = [];
  csvDataLines = [];
});

csvPreviewButton.addEventListener('click', async (): Promise<void> => {
  if (busy) return;
  const file = csvImportFileInput.files?.[0];
  if (!file) {
    csvImportStatus.textContent = 'Choose a .csv file first.';
    setStatus('Choose a .csv file first.', 'error');
    return;
  }
  setBusy(true);
  csvImportStatus.textContent = 'Reading CSV...';
  setStatus('Reading CSV...', 'neutral');
  try {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) throw new Error('CSV has no data.');
    const headers = lines[0].split(',').map((h) => h.trim());
    const samples = lines
      .slice(1, 3)
      .map((l) => l.split(',').map((c) => c.trim()));
    csvHeaders = headers;
    csvDataLines = lines.slice(1);
    csvImportStatus.textContent = `Found ${headers.length} column(s), ${csvDataLines.length} data row(s).`;
    csvColumnPreview.replaceChildren();
    const hTitle = document.createElement('div');
    hTitle.textContent = `Columns: ${headers.join(', ')}`;
    csvColumnPreview.append(hTitle);
    if (samples.length > 0) {
      const sTitle = document.createElement('div');
      sTitle.textContent = 'Sample rows:';
      csvColumnPreview.append(sTitle);
      samples.forEach((row, i) => {
        const rowEl = document.createElement('div');
        rowEl.textContent = `Row ${i + 1}: ${row.join(' | ')}`;
        csvColumnPreview.append(rowEl);
      });
    }
    csvMappingArea.replaceChildren();
    csvAccountRenames.replaceChildren();
    const mapTitle = document.createElement('div');
    mapTitle.textContent = 'Map each column:';
    csvMappingArea.append(mapTitle);
    headers.forEach((h, idx) => {
      const wrap = document.createElement('div');
      wrap.style.marginTop = '0.35rem';
      const label = document.createElement('label');
      label.textContent = `${h || 'Column ' + (idx + 1)} → `;
      const sel = document.createElement('select');
      sel.dataset.col = String(idx);
      for (const opt of [
        'ignore',
        'date',
        'amount',
        'debit',
        'credit',
        'party',
        'category',
        'account',
        'memo',
        'status',
      ]) {
        const o = document.createElement('option');
        o.value = opt;
        o.textContent = opt === 'account' ? 'Account name' : opt;
        sel.append(o);
      }
      sel.addEventListener('change', renderAccountRenameInputs);
      wrap.append(label, sel);
      csvMappingArea.append(wrap);
    });
    renderAccountRenameInputs();
    csvMappingArea.hidden = false;
    csvApplyPreviewButton.disabled = false;
    csvRowsPreview.replaceChildren();
    setStatus('CSV preview ready. Choose mapping next.', 'success');
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Could not read CSV.';
    csvImportStatus.textContent = message;
    setStatus(message, 'error');
  } finally {
    setBusy(false);
  }
});

csvApplyPreviewButton.addEventListener('click', (): void => {
  if (csvHeaders.length === 0 || csvDataLines.length === 0) {
    csvRowsPreview.textContent = 'Preview CSV first.';
    return;
  }
  const selects = Array.from(
    csvMappingArea.querySelectorAll<HTMLSelectElement>('select[data-col]'),
  );
  const mapping = selects.map((s) => s.value);
  const accountRenames = new Map<string, string>();
  for (const input of Array.from(
    csvAccountRenames.querySelectorAll<HTMLInputElement>(
      'input[data-original-account]',
    ),
  )) {
    const orig = input.dataset.originalAccount ?? '';
    const renamed = input.value.trim();
    if (orig) accountRenames.set(orig, renamed || orig);
  }
  const rows: string[][] = [];
  for (let i = 0; i < Math.min(csvDataLines.length, 20); i++) {
    const cols = csvDataLines[i].split(',').map((c) => c.trim());
    let date = '';
    let memoParts: string[] = [];
    let amountText = '';
    let debitText = '';
    let creditText = '';
    let accountText = '';
    let partyText = '';
    let categoryText = '';
    let statusText = '';
    for (let c = 0; c < mapping.length && c < cols.length; c++) {
      const val = cols[c];
      if (mapping[c] === 'date') date = val;
      else if (mapping[c] === 'memo') memoParts.push(val);
      else if (mapping[c] === 'amount') amountText = val;
      else if (mapping[c] === 'debit') debitText = val;
      else if (mapping[c] === 'credit') creditText = val;
      else if (mapping[c] === 'account') accountText = val;
      else if (mapping[c] === 'party') partyText = val;
      else if (mapping[c] === 'category') categoryText = val;
      else if (mapping[c] === 'status') statusText = val;
    }
    if (accountText && accountRenames.has(accountText)) {
      accountText = accountRenames.get(accountText) ?? accountText;
    }
    let amount = amountText;
    if (!amount && (debitText || creditText)) {
      if (
        debitText &&
        debitText !== '' &&
        debitText !== '0' &&
        debitText !== '0.00'
      )
        amount = `-${debitText.replace(/[()]/g, '')}`;
      else if (
        creditText &&
        creditText !== '' &&
        creditText !== '0' &&
        creditText !== '0.00'
      )
        amount = creditText.replace(/[()]/g, '');
    }
    const memo = memoParts.filter(Boolean).join(' | ');
    rows.push([
      date || '(no date)',
      accountText || '(no account)',
      partyText || '(no party)',
      categoryText || '(no category)',
      amount || '(no amount)',
      statusText || 'posted',
      memo || '(no memo)',
    ]);
  }
  csvRowsPreview.replaceChildren();
  const title = document.createElement('div');
  title.textContent = `Parsed preview (first ${rows.length} row(s)):`;
  csvRowsPreview.append(title);
  const table = document.createElement('table');
  table.style.width = '100%';
  table.style.borderCollapse = 'collapse';
  table.style.background = 'var(--panel)';
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  for (const h of [
    'Date',
    'Account',
    'Party',
    'Category',
    'Amount',
    'Status',
    'Memo',
  ]) {
    const th = document.createElement('th');
    th.textContent = h;
    th.style.textAlign = 'left';
    th.style.borderBottom = '1px solid var(--border)';
    th.style.padding = '0.25rem 0.5rem';
    th.style.background = 'var(--panel)';
    headRow.append(th);
  }
  thead.append(headRow);
  table.append(thead);
  const tbody = document.createElement('tbody');
  for (const r of rows) {
    const tr = document.createElement('tr');
    tr.style.background = 'var(--panel)';
    for (const cell of r) {
      const td = document.createElement('td');
      td.textContent = cell;
      td.style.padding = '0.25rem 0.5rem';
      td.style.borderBottom = '1px solid var(--border)';
      td.style.background = 'var(--panel)';
      tr.append(td);
    }
    tbody.append(tr);
  }
  table.append(tbody);
  csvRowsPreview.append(table);
  setStatus('CSV parsed preview ready (not saved).', 'success');
});

importButton.addEventListener('click', async (): Promise<void> => {
  if (busy) return;
  const file = importFileInput.files?.[0];
  if (!file) {
    importStatus.textContent = 'Choose a .json export file first.';
    setStatus('Choose a .json export file first.', 'error');
    pendingImport = null;
    confirmImportButton.disabled = true;
    return;
  }
  setBusy(true);
  importStatus.textContent = 'Reading file...';
  setStatus('Reading file...', 'neutral');
  try {
    const text = await file.text();
    const parsed = JSON.parse(text) as Record<string, unknown>;
    const fv = parsed.formatVersion;
    if (typeof fv !== 'number') {
      throw new Error('This file is missing a valid version number.');
    }
    if (fv > 1) {
      throw new Error(
        'This backup was made by a newer version of CentiCopia. Update the app to import it.',
      );
    }
    const data = parsed.data as
      | {
          accounts?: unknown[];
          parties?: unknown[];
          categories?: unknown[];
          transactions?: unknown[];
        }
      | undefined;
    if (!data || typeof data !== 'object') {
      throw new Error('This file does not look like a CentiCopia export.');
    }
    const counts =
      `Preview (not applied yet): ${data.accounts?.length ?? 0} accounts, ` +
      `${data.parties?.length ?? 0} parties, ${data.categories?.length ?? 0} categories, ` +
      `${data.transactions?.length ?? 0} transactions.`;
    pendingImport = parsed;
    confirmImportButton.disabled = false;
    importStatus.textContent = counts;
    setStatus('Preview ready. Nothing saved yet.', 'success');
  } catch (error) {
    pendingImport = null;
    confirmImportButton.disabled = true;
    const message =
      error instanceof Error ? error.message : 'Could not read that file.';
    importStatus.textContent = message;
    setStatus(message, 'error');
  } finally {
    setBusy(false);
  }
});

confirmImportButton.addEventListener('click', async (): Promise<void> => {
  if (busy || pendingImport === null) return;
  const ok = window.confirm(
    'Replace your current data with this backup? This cannot be undone.',
  );
  if (!ok) return;
  setBusy(true);
  importStatus.textContent = 'Importing...';
  setStatus('Importing...', 'neutral');
  try {
    const payload = pendingImport as {
      formatVersion: number;
      data?: {
        accounts?: unknown[];
        parties?: unknown[];
        categories?: unknown[];
        transactions?: unknown[];
      };
    };
    const dataObj = payload.data;
    if (!dataObj || typeof dataObj !== 'object') {
      throw new Error('This file does not look like a CentiCopia export.');
    }
    const exportData = {
      formatVersion: payload.formatVersion,
      accounts: Array.isArray(dataObj.accounts) ? dataObj.accounts : [],
      parties: Array.isArray(dataObj.parties) ? dataObj.parties : [],
      categories: Array.isArray(dataObj.categories) ? dataObj.categories : [],
      transactions: Array.isArray(dataObj.transactions)
        ? dataObj.transactions
        : [],
    };
    await database.applyImport(exportData as never);
    pendingImport = null;
    confirmImportButton.disabled = true;
    importFileInput.value = '';
    importStatus.textContent = 'Import complete. Your data was replaced.';
    setStatus('Import complete.', 'success');
    await refreshParties();
    await refreshCategories();
    await refreshAccounts();
    await refreshTransactions();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Import failed.';
    importStatus.textContent = message;
    setStatus(message, 'error');
  } finally {
    setBusy(false);
  }
});

exportButton.addEventListener('click', async (): Promise<void> => {
  if (busy) return;
  setBusy(true);
  exportStatus.textContent = 'Preparing export...';
  setStatus('Preparing export...', 'neutral');
  try {
    const data = await database.getExportData();
    const payload = {
      formatVersion: data.formatVersion,
      exportedAt: new Date().toISOString(),
      app: { name: 'CentiCopia', exportSource: 'web' as const },
      data: {
        accounts: data.accounts,
        parties: data.parties,
        categories: data.categories,
        transactions: data.transactions,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const date = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `centicopia-export-${date}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    exportStatus.textContent = 'Export downloaded.';
    setStatus('Export downloaded.', 'success');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Export failed.';
    exportStatus.textContent = message;
    setStatus(message, 'error');
  } finally {
    setBusy(false);
  }
});

const viewTabs = document.querySelectorAll<HTMLButtonElement>('.view-tab');
const views = document.querySelectorAll<HTMLElement>(
  '#view-accounts, #view-parties, #view-categories, #view-import',
);

function showView(name: string): void {
  for (const tab of viewTabs) {
    const isAccountsTab = tab.dataset.view === 'accounts';
    const active =
      tab.dataset.view === name &&
      !(isAccountsTab && name === 'accounts' && selectedAccountId !== null);
    tab.classList.toggle('is-active', active);
  }

  for (const view of views) {
    view.hidden = view.id !== `view-${name}`;
  }

  viewMenu.classList.remove('is-open');
  menuToggle.setAttribute('aria-expanded', 'false');
}

for (const tab of viewTabs) {
  tab.addEventListener('click', (): void => {
    if (tab.dataset.view === 'accounts') {
      selectedAccountId = null;
      renderNavAccountGroups();
      renderSelectedAccount();
    }
    showView(tab.dataset.view ?? 'accounts');
  });
}

let allAccounts: Account[] = [];
let allParties: Party[] = [];
let allCategories: Category[] = [];
let allTransactions: TransactionSummary[] = [];
let selectedAccountId: string | null = null;
let editingCategory: Category | null = null;
let editingPartyId: string | null = null;
let editingTransactionId: string | null = null;

let busy: boolean = true;

function getElement<T extends Element>(selector: string): T {
  const element: T | null = document.querySelector<T>(selector);

  if (element === null) {
    throw new Error(`Missing UI element: ${selector}`);
  }

  return element;
}

function setBusy(value: boolean): void {
  busy = value;

  addButton.disabled = value;
  refreshButton.disabled = value;
  nameInput.disabled = value;
  typeSelect.disabled = value;
  balanceInput.disabled = value;
  dateInput.disabled = value;
  showAdmin.disabled = value;
  showArchived.disabled = value;
  showHidden.disabled = value;
  resetButton.disabled = value;
  exportButton.disabled = value;
  importButton.disabled = value;
  confirmImportButton.disabled = value || pendingImport === null;
  importFileInput.disabled = value;
  csvImportFileInput.disabled = value;
  csvPreviewButton.disabled = value;
  csvImportMode.disabled = value;
  addTransactionButton.disabled = value;
  newTransactionButton.disabled = value || selectedAccountId === null;

  transactionKindSelect.disabled = value;
  transactionAccountSelect.disabled = value;
  transactionToAccountSelect.disabled = value;
  transactionPartySelect.disabled = value;
  transactionPartyNewNameInput.disabled = value;
  transactionCategorySelect.disabled = value;
  transactionCategoryNewNameInput.disabled = value;
  transactionAmountInput.disabled = value;
  transactionDateInput.disabled = value;
  transactionStatusSelect.disabled = value;
  transactionMemoInput.disabled = value;
  addPartyButton.disabled = value;
  refreshPartiesButton.disabled = value;
  partyNameInput.disabled = value;
  editPartyNameInput.disabled = value;
  editPartyPhoneInput.disabled = value;
  editPartyEmailInput.disabled = value;
  editPartyAddressLine1Input.disabled = value;
  editPartyAddressLine2Input.disabled = value;
  editPartyCityInput.disabled = value;
  editPartyStateInput.disabled = value;
  editPartyZipInput.disabled = value;
  savePartyButton.disabled = value;
  cancelPartyEditButton.disabled = value;
  addCategoryButton.disabled = value;
  refreshCategoriesButton.disabled = value;
  categoryNameInput.disabled = value;
  categoryKindSelect.disabled = value;
  editCategoryNameInput.disabled = value;
  saveCategoryButton.disabled = value;
  cancelCategoryEditButton.disabled = value;
}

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

function addNamedOptions(
  select: HTMLSelectElement,
  names: readonly string[],
): void {
  for (const name of names) {
    const option = document.createElement('option');
    option.value = `name:${name}`;
    option.textContent = name;
    select.append(option);
  }
}

function fillAccountSelects(): void {
  transactionAccountSelect.replaceChildren();
  transactionToAccountSelect.replaceChildren();

  for (const account of allAccounts) {
    if (isAdmin(account) || account.isArchived || account.isHidden) continue;

    for (const select of [
      transactionAccountSelect,
      transactionToAccountSelect,
    ]) {
      const option = document.createElement('option');
      option.value = account.id;
      option.textContent = account.name;
      select.append(option);
    }
  }
}

function fillPartySelect(): void {
  transactionPartySelect.replaceChildren();
  addControlOption(transactionPartySelect, 'new', 'New party...');
  addNamedOptions(
    transactionPartySelect,
    allParties.map((party: Party): string => party.name),
  );
}

function fillCategorySelect(kind: 'expense' | 'income'): void {
  transactionCategorySelect.replaceChildren();
  addControlOption(transactionCategorySelect, 'new', 'New category...');
  for (const category of allCategories.filter(
    (c: Category): boolean => c.kind === kind,
  )) {
    const option = document.createElement('option');
    option.value = `name:${category.name}`;
    option.textContent = category.isDefault
      ? `${category.name} (default)`
      : category.name;
    transactionCategorySelect.append(option);
  }
}

function syncNewNameInputs(): void {
  transactionPartyNewNameInput.hidden = transactionPartySelect.value !== 'new';
  transactionCategoryNewNameInput.hidden =
    transactionCategorySelect.value !== 'new';
}

function syncTransactionFields(): void {
  const kind: string = transactionKindSelect.value;
  const isTransfer: boolean = kind === 'transfer';
  transactionTransferRow.hidden = !isTransfer;
  transactionPartyRow.hidden = isTransfer;
  transactionCategoryRow.hidden = isTransfer;
  syncNewNameInputs();
}

function onKindChange(): void {
  const kind: string = transactionKindSelect.value;
  if (kind === 'expense' || kind === 'income') fillCategorySelect(kind);
  syncTransactionFields();
}

function todayLocal(): string {
  // en-CA formats as YYYY-MM-DD in the user's local time zone.
  return new Date().toLocaleDateString('en-CA');
}

function formatAmountFromDigits(digits: string): string {
  const cents = Number.parseInt(digits, 10);
  if (Number.isNaN(cents)) return '';
  return (cents / 100).toFixed(2);
}

function resetForm(): void {
  form.reset();
  dateInput.value = todayLocal();
}

function setStatus(
  message: string,
  state: 'success' | 'error' | 'neutral' = 'neutral',
): void {
  status.textContent = message;
  status.dataset.state = state;
}

function formatAccountType(subtype: string): string {
  const labels: Record<string, string> = {
    checking: 'Checking',
    savings: 'Savings',
    cash: 'Cash',
    gift_card: 'Gift Card',
    credit_card: 'Credit Card',
    loan: 'Loan',
    other: 'Other',
  };

  return labels[subtype] ?? subtype;
}

function makeActionButton(
  label: string,
  onClick: () => void,
): HTMLButtonElement {
  const button: HTMLButtonElement = document.createElement('button');

  button.type = 'button';
  button.className = 'secondary-button';
  button.textContent = label;
  button.addEventListener('click', onClick);

  return button;
}

function changeAccount(input: UpdateAccountInput, message: string): void {
  runAction(async (): Promise<void> => {
    await database.updateAccount(input);
    await refreshAccounts();
  }, message);
}

function renameAccount(account: Account): void {
  // TODO: replace prompt() with an inline editor later.
  const next: string | null = window.prompt('New account name', account.name);

  if (next === null) return;

  changeAccount({ id: account.id, name: next }, 'Account renamed.');
}

function isAdmin(account: Account): boolean {
  return !['asset', 'liability'].includes(account.type);
}

function selectedAccountTransactions(): TransactionSummary[] {
  if (selectedAccountId === null) return [];
  return allTransactions
    .filter(
      (transaction: TransactionSummary): boolean =>
        transaction.accountId === selectedAccountId ||
        transaction.transferAccountId === selectedAccountId,
    )
    .sort((a: TransactionSummary, b: TransactionSummary): number =>
      a.occurredOn.localeCompare(b.occurredOn),
    );
}

function openEditTransactionDialog(transaction: TransactionSummary): void {
  editingTransactionId = transaction.id;
  addTransactionTitle.textContent = 'Edit Transaction';
  addTransactionButton.textContent = 'Save Changes';
  transactionForm.reset();
  transactionKindSelect.value = transaction.kind;
  if (transaction.kind === 'expense' || transaction.kind === 'income') {
    fillCategorySelect(transaction.kind);
  }
  transactionAccountSelect.value = transaction.accountId;
  if (
    transaction.kind === 'transfer' &&
    transaction.transferAccountId !== null
  ) {
    transactionToAccountSelect.value = transaction.transferAccountId;
  }
  transactionDateInput.value = transaction.occurredOn;
  transactionAmountInput.value = (transaction.amountCents / 100).toFixed(2);
  transactionStatusSelect.value = transaction.status;
  transactionMemoInput.value = transaction.memo ?? '';
  if (transaction.kind === 'expense' || transaction.kind === 'income') {
    if (transaction.partyName !== null) {
      transactionPartySelect.value = `name:${transaction.partyName}`;
    }
    transactionPartyNewNameInput.value = '';
    if (transaction.categoryName !== null) {
      transactionCategorySelect.value = `name:${transaction.categoryName}`;
    } else {
      const def = allCategories.find(
        (c: Category): boolean => c.kind === transaction.kind && c.isDefault,
      );
      if (def !== undefined) {
        transactionCategorySelect.value = `name:${def.name}`;
      }
    }
    transactionCategoryNewNameInput.value = '';
  }
  syncTransactionFields();
  transactionDialog.showModal();
}

function renderAccountTransactions(): void {
  const transactions: TransactionSummary[] = selectedAccountTransactions();
  accountTransactionList.replaceChildren();
  accountTransactionCount.textContent =
    selectedAccountId === null
      ? 'No account selected.'
      : `${transactions.length} transaction${
          transactions.length === 1 ? '' : 's'
        }`;

  if (selectedAccountId === null) return;

  if (transactions.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty-state';
    empty.textContent = 'No transactions for this account yet.';
    accountTransactionList.append(empty);
    return;
  }

  for (const transaction of transactions) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'account-item account-item-button';
    button.textContent = `${transaction.occurredOn} · ${transaction.kind} · ${formatCents(transaction.amountCents)}`;
    button.addEventListener('click', (): void => {
      openEditTransactionDialog(transaction);
    });
    item.append(button);
    accountTransactionList.append(item);
  }
}

function renderSelectedAccount(): void {
  const account: Account | undefined = allAccounts.find(
    (item: Account): boolean => item.id === selectedAccountId,
  );
  const selected: boolean = account !== undefined;
  accountsPanel.hidden = selected;
  accountDetailPanel.hidden = !selected;
  addAccountPanel.hidden = selected;
  newTransactionButton.disabled = busy || selectedAccountId === null;
  renderAccountTransactions();
  if (account === undefined) return;
  accountDetailTitle.textContent = account.name;
  accountDetailBalance.textContent =
    `${formatCents(account.clearedBalanceCents)} cleared · ` +
    `${formatCents(account.projectedBalanceCents)} projected`;
}

function selectAccount(accountId: string): void {
  selectedAccountId = accountId;
  showView('accounts');
  renderNavAccountGroups();
  renderSelectedAccount();
}

function renderNavAccountGroups(): void {
  navAccountGroups.replaceChildren();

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
      row.classList.toggle('is-active', account.id === selectedAccountId);
      row.textContent = account.name;
      row.addEventListener('click', (): void => selectAccount(account.id));
      group.append(row);
    }
    navAccountGroups.append(group);
  }
}

function renderAccounts(accounts: Account[] = allAccounts): void {
  const visible: Account[] =
    showHidden.checked && showArchived.checked && showAdmin.checked
      ? accounts
      : accounts.filter((account: Account): boolean => {
          if (!showHidden.checked && account.isHidden) return false;
          else if (!showArchived.checked && account.isArchived) return false;
          else if (!showAdmin.checked && isAdmin(account)) return false;
          else return true;
        });
  accountList.replaceChildren();

  accountCount.textContent = `${visible.length} account${visible.length === 1 ? '' : 's'}`;

  netWorthText.textContent = `Net worth (projected): ${formatCents(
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
      allAccounts.length === 0
        ? 'No accounts yet. Add one to get started.'
        : 'No accounts match the current filters.';

    accountList.append(empty);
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
        makeActionButton('Rename', (): void => renameAccount(account)),
        makeActionButton(account.isHidden ? 'Unhide' : 'Hide', (): void =>
          changeAccount(
            { id: account.id, isHidden: !account.isHidden },
            account.isHidden ? 'Account unhidden.' : 'Account hidden.',
          ),
        ),
        makeActionButton(
          account.isArchived ? 'Unarchive' : 'Archive',
          (): void =>
            changeAccount(
              { id: account.id, isArchived: !account.isArchived },
              account.isArchived ? 'Account unarchived.' : 'Account archived.',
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
    accountList.append(item);
  }
}

async function refreshAccounts(): Promise<void> {
  allAccounts = await database.getAccounts();
  renderAccounts();
  renderNavAccountGroups();
  renderSelectedAccount();
  fillAccountSelects();
}

async function refreshTransactions(): Promise<void> {
  allTransactions = await database.getTransactions();
  renderAccountTransactions();
}

function openPartyEditor(party: Party): void {
  editingPartyId = party.id;
  partyEditorName.textContent = `Editing ${party.name}`;
  editPartyNameInput.value = party.name;
  editPartyPhoneInput.value = party.phone ?? '';
  editPartyEmailInput.value = party.email ?? '';
  editPartyAddressLine1Input.value = party.addressLine1 ?? '';
  editPartyAddressLine2Input.value = party.addressLine2 ?? '';
  editPartyCityInput.value = party.city ?? '';
  editPartyStateInput.value = party.state ?? '';
  editPartyZipInput.value = party.zip ?? '';
  partyEditorPanel.hidden = false;
}

function closePartyEditor(): void {
  editingPartyId = null;
  partyEditorPanel.hidden = true;
  partyEditForm.reset();
}

cancelPartyEditButton.addEventListener('click', (): void => {
  closePartyEditor();
});

function removeParty(party: Party): void {
  void runAction(async (): Promise<void> => {
    await database.removeParty(party.id);
    if (editingPartyId === party.id) closePartyEditor();
    await refreshParties();
  }, 'Party removed.');
}

function renderParties(parties: Party[] = allParties): void {
  partyList.replaceChildren();
  partyCount.textContent = `${parties.length} parties`;

  if (parties.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty-state';
    empty.textContent = 'No parties yet. Add one to get started.';
    partyList.append(empty);
    return;
  }

  for (const party of parties) {
    const item = document.createElement('li');
    item.className = 'account-item';
    const name = document.createElement('span');
    name.textContent = party.name;
    const edit = makeActionButton('Edit', (): void => {
      openPartyEditor(party);
    });
    const remove = makeActionButton('Remove', (): void => {
      removeParty(party);
    });
    item.append(name, edit, remove);
    partyList.append(item);
  }
}

function openCategoryEditor(category: Category): void {
  editingCategory = category;
  categoryEditorName.textContent = `${category.kind} category${
    category.isDefault ? ' — current default' : ''
  }`;
  editCategoryNameInput.value = category.name;
  categoryEditorPanel.hidden = false;
}

function closeCategoryEditor(): void {
  editingCategory = null;
  categoryEditorPanel.hidden = true;
  categoryEditForm.reset();
}

cancelCategoryEditButton.addEventListener('click', (): void => {
  closeCategoryEditor();
});

function renderCategories(categories: Category[] = allCategories): void {
  expenseCategoryList.replaceChildren();
  incomeCategoryList.replaceChildren();
  categoryCount.textContent = `${categories.length} categories`;

  for (const category of categories) {
    const item = document.createElement('li');
    item.className = 'account-item';
    const name = document.createElement('span');
    name.textContent = category.isDefault
      ? `${category.name} (default)`
      : category.name;
    const edit = makeActionButton('Edit', (): void => {
      openCategoryEditor(category);
    });
    item.append(name, edit);

    if (!category.isDefault) {
      const makeDefault = makeActionButton('Make default', (): void => {
        makeCategoryDefault(category);
      });
      item.append(makeDefault);

      const remove = makeActionButton('Remove', (): void => {
        removeCategory(category);
      });
      item.append(remove);
    }

    const list =
      category.kind === 'expense' ? expenseCategoryList : incomeCategoryList;
    list.append(item);
  }
}

function makeCategoryDefault(category: Category): void {
  void runAction(async (): Promise<void> => {
    await database.setDefaultCategory(category.id);
    closeCategoryEditor();
    await refreshCategories();
  }, 'Default category changed.');
}

function removeCategory(category: Category): void {
  void runAction(async (): Promise<void> => {
    await database.removeCategory(category.id);
    if (editingCategory?.id === category.id) closeCategoryEditor();
    await refreshCategories();
  }, 'Category removed.');
}

function resetPartyForm(): void {
  partyForm.reset();
}

function partyNameIsAvailable(name: string, exceptId?: string): boolean {
  const existingNames: string[] = allParties
    .filter((party: Party): boolean => party.id !== exceptId)
    .map((party: Party): string => party.name);
  const exact: string | undefined = findExactName(existingNames, name);
  if (exact !== undefined) {
    setStatus(`A party named "${exact}" already exists.`, 'error');
    return false;
  }

  const near: string | undefined = findNearName(existingNames, name);
  if (near !== undefined) {
    const message: string = `A party named "${near}" already exists. Use "${name}" anyway?`;
    if (!window.confirm(message)) {
      setStatus('Party changes cancelled.');
      return false;
    }
  }

  return true;
}

function categoryNameIsAvailable(
  name: string,
  kind: CategoryKind,
  exceptId?: string,
): boolean {
  const existingNames: string[] = allCategories
    .filter(
      (category: Category): boolean =>
        category.kind === kind && category.id !== exceptId,
    )
    .map((category: Category): string => category.name);
  const exact = findExactName(existingNames, name);
  if (exact !== undefined) {
    setStatus(`A category named "${exact}" already exists.`, 'error');
    return false;
  }
  const near = findNearName(existingNames, name);
  if (near !== undefined) {
    const message = `A category named "${near}" already exists. Use "${name}" anyway?`;
    if (!window.confirm(message)) {
      setStatus('Category changes cancelled.');
      return false;
    }
  }
  return true;
}

partyForm.addEventListener('submit', (event: SubmitEvent): void => {
  event.preventDefault();

  const name: string = partyNameInput.value.trim();
  if (!partyNameIsAvailable(name)) return;

  void runAction(async (): Promise<void> => {
    await database.createParty({ name });

    await refreshParties();
    resetPartyForm();
  }, 'Party created successfully.');
});

partyEditForm.addEventListener('submit', (event: SubmitEvent): void => {
  event.preventDefault();
  const partyId: string | null = editingPartyId;
  if (partyId === null) return;

  const name: string = editPartyNameInput.value.trim();
  if (!partyNameIsAvailable(name, partyId)) return;

  void runAction(async (): Promise<void> => {
    await database.updateParty(partyId, {
      name,
      phone: editPartyPhoneInput.value,
      email: editPartyEmailInput.value,
      addressLine1: editPartyAddressLine1Input.value,
      addressLine2: editPartyAddressLine2Input.value,
      city: editPartyCityInput.value,
      state: editPartyStateInput.value,
      zip: editPartyZipInput.value,
    });

    await refreshParties();
    closePartyEditor();
  }, 'Party updated successfully.');
});

async function refreshParties(): Promise<void> {
  allParties = await database.getParties();
  renderParties();
  fillPartySelect();
}

refreshPartiesButton.addEventListener('click', (): void => {
  void runAction(refreshParties, 'Parties refreshed successfully.');
});

categoryForm.addEventListener('submit', (event: SubmitEvent): void => {
  event.preventDefault();

  const name: string = categoryNameInput.value.trim();
  const kind: string = categoryKindSelect.value;
  if (kind !== 'income' && kind !== 'expense') return;
  if (!categoryNameIsAvailable(name, kind)) return;

  void runAction(async (): Promise<void> => {
    await database.createCategory({ name, kind });

    await refreshCategories();
    categoryForm.reset();
  }, 'Category created successfully.');
});

categoryEditForm.addEventListener('submit', (event: SubmitEvent): void => {
  event.preventDefault();
  const category: Category | null = editingCategory;
  if (category === null) return;

  const name: string = editCategoryNameInput.value.trim();
  if (!categoryNameIsAvailable(name, category.kind, category.id)) return;

  void runAction(async (): Promise<void> => {
    await database.updateCategoryName(category.id, { name });

    await refreshCategories();
    closeCategoryEditor();
  }, 'Category updated successfully.');
});

async function refreshCategories(): Promise<void> {
  allCategories = await database.getCategories();
  renderCategories();
  const kind: string = transactionKindSelect.value;
  fillCategorySelect(kind === 'income' ? 'income' : 'expense');
  syncTransactionFields();
}

refreshCategoriesButton.addEventListener('click', (): void => {
  void runAction(refreshCategories, 'Categories refreshed successfully.');
});

showArchived.addEventListener('change', (): void => {
  renderAccounts();
});
showHidden.addEventListener('change', (): void => {
  renderAccounts();
});
showAdmin.addEventListener('change', (): void => {
  renderAccounts();
});

async function runAction(
  action: () => Promise<void>,
  successMessage: string,
): Promise<void> {
  if (busy) return;

  setBusy(true);
  setStatus('Working...');

  try {
    await action();
    setStatus(successMessage, 'success');
  } catch (error: unknown) {
    setStatus(error instanceof Error ? error.message : String(error), 'error');
  } finally {
    setBusy(false);
  }
}

function isAccountSubtype(value: string): value is AccountSubtype {
  return accountTypes.has(value);
}

form.addEventListener('submit', (event: SubmitEvent): void => {
  event.preventDefault();

  const name: string = nameInput.value.trim();
  const existingNames: string[] = allAccounts.map(
    (account: Account): string => account.name,
  );
  const exact: string | undefined = findExactName(existingNames, name);
  if (exact !== undefined) {
    setStatus(`An account named "${exact}" already exists.`, 'error');
    return;
  }

  const near: string | undefined = findNearName(existingNames, name);
  if (near !== undefined) {
    const message: string = `An account named "${near}" already exists. Create "${name}" anyway?`;
    if (!window.confirm(message)) {
      setStatus('Account creation cancelled.');
      return;
    }
  }

  void runAction(async (): Promise<void> => {
    const subtype: string = typeSelect.value;
    const balanceText: string = balanceInput.value.trim();
    const openingBalanceCents: number | null =
      balanceText === '' ? 0 : parseCents(balanceText);

    if (openingBalanceCents === null) {
      throw new Error('Opening balance must be an amount like 500.00.');
    }

    if (name.length === 0) {
      throw new Error('Please enter an account name.');
    }

    if (!isAccountSubtype(subtype)) {
      throw new Error('Invalid account type.');
    }

    await database.createAccount({
      name,
      subtype,
      openingBalanceCents,
      openingDate: dateInput.value,
    });

    await refreshAccounts();
    resetForm();
  }, 'Account created successfully.');
});

refreshButton.addEventListener('click', (): void => {
  void runAction(refreshAccounts, 'Accounts refreshed successfully.');
});

transactionKindSelect.addEventListener('change', onKindChange);
transactionPartySelect.addEventListener('change', syncNewNameInputs);
transactionCategorySelect.addEventListener('change', syncNewNameInputs);

transactionAmountInput.addEventListener('input', (): void => {
  const digits = transactionAmountInput.value.replace(/\D/g, '');
  if (digits === '') {
    transactionAmountInput.value = '';
    return;
  }
  transactionAmountInput.value = formatAmountFromDigits(digits);
});

newTransactionButton.addEventListener('click', (): void => {
  if (selectedAccountId === null) return;
  editingTransactionId = null;
  addTransactionTitle.textContent = 'Add Transaction';
  addTransactionButton.textContent = 'Add Transaction';
  transactionForm.reset();
  transactionDateInput.value = todayLocal();
  transactionStatusSelect.value = 'planned';
  transactionKindSelect.value = 'expense';
  fillCategorySelect('expense');
  transactionAccountSelect.value = selectedAccountId;
  syncTransactionFields();
  transactionDialog.showModal();
});

closeTransactionDialogButton.addEventListener('click', (): void => {
  transactionDialog.close();
});

transactionForm.addEventListener('submit', (event: SubmitEvent): void => {
  event.preventDefault();

  void runAction(
    async (): Promise<void> => {
      const kind = transactionKindSelect.value;
      const amountCents = parseCents(transactionAmountInput.value.trim());
      if (amountCents === null || amountCents <= 0) {
        throw new Error('Amount must be a positive number like 12.34.');
      }

      const occurredOn = transactionDateInput.value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn)) {
        throw new Error('Please enter a valid date.');
      }

      const status = transactionStatusSelect.value;
      if (status !== 'planned' && status !== 'pending' && status !== 'posted') {
        throw new Error('Invalid status.');
      }

      const memo = transactionMemoInput.value.trim();

      let input: CreateTransactionInput;

      if (kind === 'transfer') {
        const accountId = transactionAccountSelect.value;
        const transferAccountId = transactionToAccountSelect.value;
        if (accountId === transferAccountId) {
          throw new Error('Source and destination accounts must be different.');
        }
        input = {
          kind: 'transfer',
          accountId,
          transferAccountId,
          occurredOn,
          amountCents,
          status,
          memo: memo === '' ? null : memo,
        };
      } else if (kind === 'expense' || kind === 'income') {
        const partyValue = transactionPartySelect.value;
        let partyName = '';
        if (partyValue === 'new') {
          partyName = transactionPartyNewNameInput.value.trim();
          if (partyName.length === 0) {
            throw new Error('Please enter a party name.');
          }
        } else if (partyValue.startsWith('name:')) {
          partyName = partyValue.slice(5);
        } else {
          throw new Error('Please choose a party.');
        }

        const categoryValue = transactionCategorySelect.value;
        let categoryName: string | undefined;
        if (categoryValue === 'new') {
          const newCategoryName = transactionCategoryNewNameInput.value.trim();
          if (newCategoryName.length === 0) {
            throw new Error('Please enter a category name.');
          }
          categoryName = newCategoryName;
        } else if (categoryValue.startsWith('name:')) {
          categoryName = categoryValue.slice(5);
        } else {
          throw new Error('Please choose a category.');
        }

        input = {
          kind,
          accountId: transactionAccountSelect.value,
          partyName,
          categoryName,
          occurredOn,
          amountCents,
          status,
          memo: memo === '' ? null : memo,
        };
      } else {
        throw new Error('Invalid transaction type.');
      }

      if (editingTransactionId !== null) {
        await database.updateTransaction({
          id: editingTransactionId,
          ...input,
        });
      } else {
        await database.createTransaction(input);
      }
      transactionDialog.close();
      editingTransactionId = null;
      await refreshAccounts();
      await refreshTransactions();
      await refreshParties();
      await refreshCategories();
    },
    editingTransactionId !== null
      ? 'Transaction updated successfully.'
      : 'Transaction created successfully.',
  );
});

resetButton.addEventListener('click', (): void => {
  const phrase: string | null = window.prompt(
    'Type DELETE MY DATA to erase all accounts and transactions. Backups are not created automatically.',
  );

  if (phrase !== 'DELETE MY DATA') {
    setStatus('Reset cancelled; no data was changed.');
    return;
  }

  void runAction(async (): Promise<void> => {
    await database.resetData();
    closeCategoryEditor();
    await refreshAccounts();
    await refreshCategories();
  }, 'All data was reset.');
});

async function initializeApp(): Promise<void> {
  setBusy(true);

  try {
    const ready = await database.ready;

    databaseInfo.textContent = `SQLite ${ready.sqliteVersion} | Schema ${ready.schemaVersion}`;

    await refreshAccounts();
    await refreshParties();
    await refreshCategories();
    await refreshTransactions();
    fillAccountSelects();
    fillPartySelect();
    fillCategorySelect('expense');
    syncTransactionFields();

    setStatus('Local database connected.', 'success');
    setBusy(false);
  } catch (error: unknown) {
    setStatus(error instanceof Error ? error.message : String(error), 'error');

    accountCount.textContent = 'Database unavailable.';
  }
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {
    // Offline support is optional; the app still works online.
  });
}

void initializeApp();
