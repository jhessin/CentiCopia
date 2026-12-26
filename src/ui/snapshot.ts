/**
 * Database-file download/restore UI on the Import/Export page.
 * Inputs: button clicks and a chosen .sqlite3 file. Outputs: a downloaded
 * database file, or a preview-then-confirm restore with refreshed views.
 * Follows the JSON backup flow in backup.ts: preview first, nothing changes
 * until the user confirms.
 */

import { state } from './state';
import { getSnapshotElements } from './snapshotDom';
import {
  snapshotDownloadedMessage,
  snapshotPreviewMessage,
  snapshotRestoreConfirmMessage,
} from './snapshotMessages';
import type { ViewDeps } from './types';

/**
 * Download bytes as a file.
 * Inputs: bytes, file name, MIME type. Output: none. Side effect: a browser
 * download. Shared with the recovery screen's set-aside file download.
 */
export function downloadBytes(
  bytes: Uint8Array,
  fileName: string,
  mimeType: string,
): void {
  const blob = new Blob([bytes.slice()], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/**
 * Wire the database-file download, preview, and restore controls.
 * Input: shared UI dependencies. Output: none; listeners are attached.
 */
export function setupSnapshot(deps: ViewDeps): void {
  const elements = getSnapshotElements();
  let pendingBytes: Uint8Array | null = null;

  elements.fileInput.addEventListener('change', (): void => {
    pendingBytes = null;
    elements.restoreButton.disabled = true;
    elements.statusText.textContent = '';
  });

  elements.downloadButton.addEventListener('click', async (): Promise<void> => {
    if (state.busy) return;
    deps.actions.setBusy(true);
    elements.statusText.textContent = 'Preparing database file...';
    try {
      const snapshot = await deps.database.exportSnapshot();
      const date = new Date().toISOString().slice(0, 10);
      downloadBytes(
        snapshot.bytes,
        `centicopia-database-${date}.sqlite3`,
        'application/vnd.sqlite3',
      );
      const message = snapshotDownloadedMessage(
        snapshot.sizeBytes,
        snapshot.schemaVersion,
      );
      elements.statusText.textContent = message;
      deps.actions.setStatus('Database file downloaded.', 'success');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Download failed.';
      elements.statusText.textContent = message;
      deps.actions.setStatus(message, 'error');
    } finally {
      deps.actions.setBusy(false);
    }
  });

  elements.previewButton.addEventListener('click', async (): Promise<void> => {
    if (state.busy) return;
    const file = elements.fileInput.files?.[0];
    if (!file) {
      elements.statusText.textContent =
        'Choose a .sqlite3 database file first.';
      return;
    }
    deps.actions.setBusy(true);
    elements.statusText.textContent = 'Checking file...';
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const validation = await deps.database.validateSnapshot(bytes);
      pendingBytes = validation.valid ? bytes : null;
      elements.restoreButton.disabled = !validation.valid;
      elements.statusText.textContent = snapshotPreviewMessage(validation);
      deps.actions.setStatus(
        validation.valid
          ? 'Preview ready. Nothing changed yet.'
          : 'That file cannot be restored.',
        validation.valid ? 'success' : 'error',
      );
    } catch (error) {
      pendingBytes = null;
      elements.restoreButton.disabled = true;
      const message =
        error instanceof Error ? error.message : 'Could not read that file.';
      elements.statusText.textContent = message;
      deps.actions.setStatus(message, 'error');
    } finally {
      deps.actions.setBusy(false);
    }
  });

  elements.restoreButton.addEventListener('click', async (): Promise<void> => {
    if (state.busy || pendingBytes === null) return;
    const ok = window.confirm(snapshotRestoreConfirmMessage(true));
    if (!ok) return;
    deps.actions.setBusy(true);
    elements.statusText.textContent = 'Restoring...';
    try {
      const result = await deps.database.restoreSnapshot(pendingBytes);
      pendingBytes = null;
      elements.restoreButton.disabled = true;
      elements.fileInput.value = '';
      elements.statusText.textContent =
        'Restore complete. Your previous database copy is kept in the ' +
        'browser as the pre-restore copy.';
      deps.actions.setStatus(
        `Database restored (schema ${result.schemaVersion}).`,
        'success',
      );
      await deps.views.refreshParties();
      await deps.views.refreshCategories();
      await deps.views.refreshAccounts();
      await deps.views.refreshTransactions();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Restore failed.';
      elements.statusText.textContent = message;
      deps.actions.setStatus(message, 'error');
    } finally {
      deps.actions.setBusy(false);
    }
  });
}
