/**
 * Static DOM lookups for the CSV screen. Input: public/pages/import.html. Output: typed
 * element references used by csvImport.ts. Depends only on the standard DOM;
 * this file does not hold import state or wire listeners.
 */

/** Elements owned by the CSV import screen. */
export interface CsvElements {
  fileInput: HTMLInputElement;
  previewButton: HTMLButtonElement;
  modeSelect: HTMLSelectElement;
  statusText: HTMLElement;
  columnPreview: HTMLElement;
  mappingArea: HTMLElement;
  renameArea: HTMLElement;
  applyButton: HTMLButtonElement;
  commitButton: HTMLButtonElement;
  rowsPreview: HTMLElement;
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

/**
 * Look up every CSV control once during setup.
 * Inputs: none. Output: CsvElements. Side effect: throws on a missing element.
 */
export function getCsvElements(): CsvElements {
  return {
    fileInput: getElement<HTMLInputElement>('#csv-import-file'),
    previewButton: getElement<HTMLButtonElement>('#csv-preview-button'),
    modeSelect: getElement<HTMLSelectElement>('#csv-import-mode'),
    statusText: getElement<HTMLElement>('#csv-import-status'),
    columnPreview: getElement<HTMLElement>('#csv-column-preview'),
    mappingArea: getElement<HTMLElement>('#csv-mapping-area'),
    renameArea: getElement<HTMLElement>('#csv-account-renames'),
    applyButton: getElement<HTMLButtonElement>('#csv-apply-preview-button'),
    commitButton: getElement<HTMLButtonElement>('#csv-commit-button'),
    rowsPreview: getElement<HTMLElement>('#csv-rows-preview'),
  };
}
