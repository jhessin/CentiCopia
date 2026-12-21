/**
 * JSON backup export/import UI. Inputs: chosen file and export response.
 * Outputs: preview text, download, and refreshed views after import. Depends
 * on pure backupPayload helpers and shared view refresh handles.
 */

import {
  backupPreviewMessage,
  buildExportPayload,
  buildImportPayload,
  validateBackupForPreview,
} from './backupPayload';
import * as dom from './dom';
import { state } from './state';
import type { ViewDeps } from './types';

/**
 * Wire the Export and Import buttons and their file chooser.
 * Input: shared UI dependencies. Output: none; listeners are attached.
 */
export function setupBackup(deps: ViewDeps): void {
  dom.importFileInput.addEventListener('change', (): void => {
    state.pendingImport = null;
    dom.confirmImportButton.disabled = true;
    dom.importStatus.textContent = '';
  });

  dom.importButton.addEventListener('click', async (): Promise<void> => {
    if (state.busy) return;
    const file = dom.importFileInput.files?.[0];
    if (!file) {
      dom.importStatus.textContent = 'Choose a .json export file first.';
      deps.actions.setStatus('Choose a .json export file first.', 'error');
      state.pendingImport = null;
      dom.confirmImportButton.disabled = true;
      return;
    }

    deps.actions.setBusy(true);
    dom.importStatus.textContent = 'Reading file...';
    deps.actions.setStatus('Reading file...', 'neutral');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const data = validateBackupForPreview(parsed);
      state.pendingImport = parsed;
      dom.confirmImportButton.disabled = false;
      dom.importStatus.textContent = backupPreviewMessage(data);
      deps.actions.setStatus('Preview ready. Nothing saved yet.', 'success');
    } catch (error) {
      state.pendingImport = null;
      dom.confirmImportButton.disabled = true;
      const message =
        error instanceof Error ? error.message : 'Could not read that file.';
      dom.importStatus.textContent = message;
      deps.actions.setStatus(message, 'error');
    } finally {
      deps.actions.setBusy(false);
    }
  });

  dom.confirmImportButton.addEventListener('click', async (): Promise<void> => {
    if (state.busy || state.pendingImport === null) return;
    const ok = window.confirm(
      'Replace your current data with this backup? This cannot be undone.',
    );
    if (!ok) return;

    deps.actions.setBusy(true);
    dom.importStatus.textContent = 'Importing...';
    deps.actions.setStatus('Importing...', 'neutral');
    try {
      await deps.database.applyImport(
        buildImportPayload(state.pendingImport) as never,
      );
      state.pendingImport = null;
      dom.confirmImportButton.disabled = true;
      dom.importFileInput.value = '';
      dom.importStatus.textContent = 'Import complete. Your data was replaced.';
      deps.actions.setStatus('Import complete.', 'success');
      await deps.views.refreshParties();
      await deps.views.refreshCategories();
      await deps.views.refreshAccounts();
      await deps.views.refreshTransactions();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Import failed.';
      dom.importStatus.textContent = message;
      deps.actions.setStatus(message, 'error');
    } finally {
      deps.actions.setBusy(false);
    }
  });

  dom.exportButton.addEventListener('click', async (): Promise<void> => {
    if (state.busy) return;
    deps.actions.setBusy(true);
    dom.exportStatus.textContent = 'Preparing export...';
    deps.actions.setStatus('Preparing export...', 'neutral');
    try {
      const data = await deps.database.getExportData();
      const payload = buildExportPayload(data);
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
      dom.exportStatus.textContent = 'Export downloaded.';
      deps.actions.setStatus('Export downloaded.', 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Export failed.';
      dom.exportStatus.textContent = message;
      deps.actions.setStatus(message, 'error');
    } finally {
      deps.actions.setBusy(false);
    }
  });
}
