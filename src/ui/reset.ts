/**
 * Reset-data flow. Input: typed verification phrase from the user. Output:
 * database reset and refreshed account/category views. Depends on shared
 * actions and the category-editor close handle.
 */

import * as dom from './dom';
import type { ViewDeps } from './types';

/**
 * Wire the Reset button with its typed verification step.
 * Input: shared UI dependencies. Output: none; listener attached.
 */
export function setupReset(deps: ViewDeps): void {
  dom.resetButton.addEventListener('click', (): void => {
    const phrase: string | null = window.prompt(
      'Type DELETE MY DATA to erase all accounts and transactions. Backups are not created automatically.',
    );

    if (phrase !== 'DELETE MY DATA') {
      deps.actions.setStatus('Reset cancelled; no data was changed.');
      return;
    }

    void deps.actions.runAction(async (): Promise<void> => {
      await deps.database.resetData();
      deps.views.closeCategoryEditor();
      await deps.views.refreshAccounts();
      await deps.views.refreshCategories();
    }, 'All data was reset.');
  });
}
