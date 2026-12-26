/**
 * Wire the UI modules and load initial data. Inputs: the page fragments already
 * mounted in index.html by pageLoader.ts. Output: a wired UI reading and
 * writing local SQLite through DatabaseClient. This file owns only startup
 * order and cross-view wiring; each view lives in src/ui/*.
 */

import { DatabaseClient } from '../db/client';
import { setupAccounts } from './accounts';
import { setupAccountDetail } from './accountDetail';
import { setupAccountForm } from './accountForm';
import { setupAccountNav } from './accountNav';
import { setupBackup } from './backup';
import { setupCategories } from './categories';
import { setupCsvImport } from './csvImport';
import * as dom from './dom';
import { setupParties } from './parties';
import { setupPartyMergeSplit } from './partyMergeSplit';
import { showRecovery } from './recovery';
import { setupReset } from './reset';
import { setupSnapshot } from './snapshot';
import { createActions, state } from './state';
import { setupThemeToggle, initTheme } from './theme';
import { setupTransactionForm } from './transactionForm';
import { setupTransactionSelects } from './transactionSelects';
import type { ViewDeps, ViewHandles } from './types';
import { setupMenuToggle, setupViewTabs } from './views';

/**
 * Register every view, wire cross-view actions, and start the initial load.
 * Inputs: none. Output: returns immediately; initializeApp finishes async.
 * Side effects: attaches listeners and updates the status line.
 */
export function startApp(): void {
  const database = new DatabaseClient();
  const actions = createActions();

  // Views share this object instead of importing each other, which keeps the
  // dependency graph one-way: setup -> views -> shared state/helpers.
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
  const mergeSplit = setupPartyMergeSplit(deps);
  Object.assign(views, setupParties(deps, mergeSplit.queuePartyForMerge));
  Object.assign(views, setupCategories(deps));
  setupBackup(deps);
  setupSnapshot(deps);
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

  void initializeApp(database, actions, views);
}

/**
 * Load the database, fill every in-memory list, and enable the controls.
 * Inputs: database client, UI actions, and view handles. Output: resolves
 * after the initial render. Side effects: status line and database info text.
 */
async function initializeApp(
  database: DatabaseClient,
  actions: ReturnType<typeof createActions>,
  views: ViewHandles,
): Promise<void> {
  actions.setBusy(true);

  try {
    const ready = await database.ready;

    if (ready.type === 'recovery') {
      // The saved database was quarantined, not deleted. Show the recovery
      // screen and stop: no view can load data until the user restores,
      // imports, or starts fresh (which reloads the page).
      dom.databaseInfo.textContent = `SQLite ${ready.sqliteVersion} | Recovery`;
      dom.accountCount.textContent = 'Database needs recovery.';
      actions.setBusy(false);
      showRecovery(database, ready.recovery, actions);
      return;
    }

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
