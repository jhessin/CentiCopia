/**
 * App bootstrap. Inputs: the static index.html shell. Output: a wired UI that
 * reads and writes local SQLite through DatabaseClient. This file owns only
 * startup order and cross-view wiring; each view lives in src/ui/*.
 */

import './styles/main.css';

import { DatabaseClient } from './db/client';
import { setupAccounts } from './ui/accounts';
import { setupAccountDetail } from './ui/accountDetail';
import { setupAccountForm } from './ui/accountForm';
import { setupAccountNav } from './ui/accountNav';
import { setupBackup } from './ui/backup';
import { setupCategories } from './ui/categories';
import { setupCsvImport } from './ui/csvImport';
import * as dom from './ui/dom';
import { setupParties } from './ui/parties';
import { setupReset } from './ui/reset';
import { createActions, state } from './ui/state';
import { setupThemeToggle, initTheme } from './ui/theme';
import { setupTransactionForm } from './ui/transactionForm';
import { setupTransactionSelects } from './ui/transactionSelects';
import type { ViewDeps, ViewHandles } from './ui/types';
import { setupMenuToggle, setupViewTabs } from './ui/views';

const database = new DatabaseClient();
const actions = createActions();

// Views share this object instead of importing each other, which keeps the
// dependency graph one-way: main -> views -> shared state/helpers.
const views = {} as ViewHandles;
const deps: ViewDeps = { database, actions, views };

initTheme();
setupThemeToggle();
setupMenuToggle();

Object.assign(views, setupAccounts(deps));
Object.assign(views, setupAccountNav(deps));
Object.assign(views, setupAccountDetail(deps));
Object.assign(views, setupAccountForm(deps));
Object.assign(views, setupTransactionSelects(deps));
Object.assign(views, setupTransactionForm(deps));
Object.assign(views, setupParties(deps));
Object.assign(views, setupCategories(deps));
setupBackup(deps);
setupReset(deps);

actions.setCsvBusy(
  setupCsvImport({
    database,
    setBusy: actions.setBusy,
    setStatus: actions.setStatus,
    getExistingAccountNames: (): string[] =>
      state.allAccounts.map((account): string => account.name),
    refreshAll: async (): Promise<void> => {
      await views.refreshAccounts();
      await views.refreshParties();
      await views.refreshCategories();
      await views.refreshTransactions();
      views.fillAccountSelects();
      views.fillPartySelect();
      views.fillCategorySelect('expense');
      views.syncTransactionFields();
    },
  }).setBusy,
);

setupViewTabs((): void => {
  state.selectedAccountId = null;
  views.renderNavAccountGroups();
  views.renderSelectedAccount();
});

/**
 * Load the database, fill every in-memory list, and enable the controls.
 * Inputs: none. Output: resolves after the initial render.
 * Side effects: status line and database info text.
 */
async function initializeApp(): Promise<void> {
  actions.setBusy(true);

  try {
    const ready = await database.ready;

    dom.databaseInfo.textContent = `SQLite ${ready.sqliteVersion} | Schema ${ready.schemaVersion}`;

    await views.refreshAccounts();
    await views.refreshParties();
    await views.refreshCategories();
    await views.refreshTransactions();
    views.fillAccountSelects();
    views.fillPartySelect();
    views.fillCategorySelect('expense');
    views.syncTransactionFields();

    actions.setStatus('Local database connected.', 'success');
    actions.setBusy(false);
  } catch (error: unknown) {
    actions.setStatus(
      error instanceof Error ? error.message : String(error),
      'error',
    );
    dom.accountCount.textContent = 'Database unavailable.';
  }
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {
    // Offline support is optional; the app still works online.
  });
}

void initializeApp();
