/**
 * Static DOM lookups for the database-file and recovery controls.
 * Input: index.html (recovery panel) and public/pages/import.html (database
 * file section). Output: typed element references. Depends only on the
 * standard DOM; holds no state and wires no listeners. Split out like
 * csvDom.ts so dom.ts stays under the line cap.
 */

/** Elements owned by the Import/Export database-file section. */
export interface SnapshotElements {
  downloadButton: HTMLButtonElement;
  fileInput: HTMLInputElement;
  previewButton: HTMLButtonElement;
  restoreButton: HTMLButtonElement;
  statusText: HTMLElement;
}

/** Elements owned by the startup recovery panel. */
export interface RecoveryElements {
  panel: HTMLElement;
  message: HTMLElement;
  snapshotFileInput: HTMLInputElement;
  snapshotPreviewButton: HTMLButtonElement;
  snapshotRestoreButton: HTMLButtonElement;
  jsonFileInput: HTMLInputElement;
  jsonRestoreButton: HTMLButtonElement;
  downloadButton: HTMLButtonElement;
  startFreshButton: HTMLButtonElement;
  statusText: HTMLElement;
}

/**
 * Require one element by selector.
 * Input: CSS selector. Output: typed element. Throws if the shell changed.
 */
function getElement<T extends Element>(selector: string): T {
  const element: T | null = document.querySelector<T>(selector);
  if (element === null) throw new Error(`Missing UI element: ${selector}`);
  return element;
}

/** Look up the database-file controls once during setup. */
export function getSnapshotElements(): SnapshotElements {
  return {
    downloadButton: getElement<HTMLButtonElement>('#snapshot-download-button'),
    fileInput: getElement<HTMLInputElement>('#snapshot-file'),
    previewButton: getElement<HTMLButtonElement>('#snapshot-preview-button'),
    restoreButton: getElement<HTMLButtonElement>('#snapshot-restore-button'),
    statusText: getElement<HTMLElement>('#snapshot-status'),
  };
}

/** Look up the recovery panel controls once during setup. */
export function getRecoveryElements(): RecoveryElements {
  return {
    panel: getElement<HTMLElement>('#recovery-panel'),
    message: getElement<HTMLElement>('#recovery-message'),
    snapshotFileInput: getElement<HTMLInputElement>('#recovery-snapshot-file'),
    snapshotPreviewButton: getElement<HTMLButtonElement>(
      '#recovery-snapshot-preview-button',
    ),
    snapshotRestoreButton: getElement<HTMLButtonElement>(
      '#recovery-snapshot-restore-button',
    ),
    jsonFileInput: getElement<HTMLInputElement>('#recovery-json-file'),
    jsonRestoreButton: getElement<HTMLButtonElement>(
      '#recovery-json-restore-button',
    ),
    downloadButton: getElement<HTMLButtonElement>('#recovery-download-button'),
    startFreshButton: getElement<HTMLButtonElement>(
      '#recovery-start-fresh-button',
    ),
    statusText: getElement<HTMLElement>('#recovery-status'),
  };
}
