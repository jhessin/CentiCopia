/**
 * Startup recovery screen. Shown only when the worker quarantined the saved
 * database instead of opening it. Inputs: the recovery info and the user's
 * chosen backup file. Outputs: restore from a database file, restore from a
 * JSON export, download of the set-aside file, or a strongly confirmed
 * start-fresh. After any successful recovery the page reloads, so the app
 * starts cleanly against the recovered database.
 */

import type { DatabaseClient } from '../db/client';
import type { RecoveryInfo } from '../db/types';
import { buildImportPayload, validateBackupForPreview } from './backupPayload';
import { downloadBytes } from './snapshot';
import { getRecoveryElements } from './snapshotDom';
import {
  snapshotPreviewMessage,
  snapshotRestoreConfirmMessage,
} from './snapshotMessages';
import type { UiActions } from './types';

/**
 * Show and wire the recovery panel.
 * Inputs: database client, recovery info from startup, shared actions.
 * Output: none. Side effects: panel becomes visible; listeners attached.
 */
export function showRecovery(
  database: DatabaseClient,
  recovery: RecoveryInfo,
  actions: UiActions,
): void {
  const elements = getRecoveryElements();
  let pendingBytes: Uint8Array | null = null;

  elements.panel.hidden = false;
  elements.message.textContent = recovery.message;
  actions.setStatus(
    'Your saved database needs recovery. Nothing was deleted.',
    'error',
  );

  /** Report an outcome in the panel and the shared status line. */
  function report(message: string, kind: 'success' | 'error'): void {
    elements.statusText.textContent = message;
    actions.setStatus(message, kind);
  }

  elements.snapshotFileInput.addEventListener('change', (): void => {
    pendingBytes = null;
    elements.snapshotRestoreButton.disabled = true;
    elements.statusText.textContent = '';
  });

  elements.snapshotPreviewButton.addEventListener(
    'click',
    async (): Promise<void> => {
      const file = elements.snapshotFileInput.files?.[0];
      if (!file) {
        report('Choose a .sqlite3 database file first.', 'error');
        return;
      }
      elements.statusText.textContent = 'Checking file...';
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const validation = await database.validateSnapshot(bytes);
        pendingBytes = validation.valid ? bytes : null;
        elements.snapshotRestoreButton.disabled = !validation.valid;
        report(
          snapshotPreviewMessage(validation),
          validation.valid ? 'success' : 'error',
        );
      } catch (error) {
        pendingBytes = null;
        elements.snapshotRestoreButton.disabled = true;
        report(
          error instanceof Error ? error.message : 'Could not read that file.',
          'error',
        );
      }
    },
  );

  elements.snapshotRestoreButton.addEventListener(
    'click',
    async (): Promise<void> => {
      if (pendingBytes === null) return;
      const ok = window.confirm(
        snapshotRestoreConfirmMessage(!recovery.quarantinedInPlace),
      );
      if (!ok) return;
      elements.statusText.textContent = 'Restoring...';
      try {
        await database.restoreSnapshot(pendingBytes);
        report('Restore complete. Reloading...', 'success');
        window.location.reload();
      } catch (error) {
        report(
          error instanceof Error ? error.message : 'Restore failed.',
          'error',
        );
      }
    },
  );

  elements.jsonRestoreButton.addEventListener(
    'click',
    async (): Promise<void> => {
      const file = elements.jsonFileInput.files?.[0];
      if (!file) {
        report('Choose a CentiCopia export (.json) first.', 'error');
        return;
      }
      try {
        const parsed = JSON.parse(await file.text()) as Record<string, unknown>;
        validateBackupForPreview(parsed);
        const ok = window.confirm(
          'Replace the recovered data with this JSON export? ' +
            'The set-aside database file is kept as it was found.',
        );
        if (!ok) return;
        elements.statusText.textContent = 'Restoring...';
        await database.applyImport(buildImportPayload(parsed) as never);
        report('Restore complete. Reloading...', 'success');
        window.location.reload();
      } catch (error) {
        report(
          error instanceof Error ? error.message : 'Restore failed.',
          'error',
        );
      }
    },
  );

  elements.downloadButton.addEventListener('click', async (): Promise<void> => {
    try {
      const quarantined = await database.exportQuarantined();
      downloadBytes(
        quarantined.bytes,
        quarantined.fileName,
        'application/vnd.sqlite3',
      );
      report(
        'Set-aside database file downloaded exactly as it was found.',
        'success',
      );
    } catch (error) {
      report(
        error instanceof Error ? error.message : 'Download failed.',
        'error',
      );
    }
  });

  elements.startFreshButton.addEventListener(
    'click',
    async (): Promise<void> => {
      // Same typed-phrase pattern as reset: starting fresh is the one
      // recovery choice that gives up on the saved data, so it must be
      // deliberate. The worker still refuses if an in-place quarantined file
      // has not been preserved.
      const phrase: string | null = window.prompt(
        'Type START FRESH to begin with an empty database. ' +
          'The set-aside file stays saved in the browser unless you ' +
          'downloaded it; your accounts and transactions will not come back.',
      );
      if (phrase !== 'START FRESH') {
        report('Start fresh cancelled; nothing was changed.', 'error');
        return;
      }
      try {
        await database.startFresh();
        report('Empty database created. Reloading...', 'success');
        window.location.reload();
      } catch (error) {
        report(
          error instanceof Error ? error.message : 'Start fresh failed.',
          'error',
        );
      }
    },
  );
}
