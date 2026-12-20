/**
 * CSV import screen. Owns only this section of the DOM: file choice,
 * column mapping, previews, and the final import action. Data rules live in
 * src/core/csv; database writes stay behind DatabaseClient.
 */

import { mapCsvRow, parseCsv, type CsvRow } from '../core/csv';
import type { DatabaseClient } from '../db/client';
import {
  readMapping,
  readRenames,
  renderColumnPreview,
  renderMapping,
  renderRenames,
  renderTable,
} from './csvPreview';

type StatusState = 'success' | 'error' | 'neutral';

export interface CsvImportOptions {
  database: DatabaseClient;
  setBusy(value: boolean): void;
  setStatus(message: string, state?: StatusState): void;
  getExistingAccountNames(): string[];
  refreshAll(): Promise<void>;
}

export interface CsvImportController {
  setBusy(value: boolean): void;
}
function getElement<T extends Element>(selector: string): T {
  const element: T | null = document.querySelector<T>(selector);
  if (element === null) throw new Error(`Missing UI element: ${selector}`);
  return element;
}

/** Wire the CSV section once and return a small busy-state controller. */
export function setupCsvImport(options: CsvImportOptions): CsvImportController {
  const fileInput = getElement<HTMLInputElement>('#csv-import-file');
  const previewButton = getElement<HTMLButtonElement>('#csv-preview-button');
  const modeSelect = getElement<HTMLSelectElement>('#csv-import-mode');
  const statusText = getElement<HTMLElement>('#csv-import-status');
  const columnPreview = getElement<HTMLElement>('#csv-column-preview');
  const mappingArea = getElement<HTMLElement>('#csv-mapping-area');
  const renameArea = getElement<HTMLElement>('#csv-account-renames');
  const applyButton = getElement<HTMLButtonElement>(
    '#csv-apply-preview-button',
  );
  const commitButton = getElement<HTMLButtonElement>('#csv-commit-button');
  const rowsPreview = getElement<HTMLElement>('#csv-rows-preview');

  let headers: string[] = [];
  let dataRows: string[][] = [];
  let resolved: CsvRow[] | null = null;
  let uiBusy: boolean = false;
  function updateButtons(): void {
    fileInput.disabled = uiBusy;
    previewButton.disabled = uiBusy;
    modeSelect.disabled = uiBusy;
    applyButton.disabled = uiBusy || dataRows.length === 0;
    commitButton.disabled = uiBusy || resolved === null;
  }

  function clear(): void {
    headers = [];
    dataRows = [];
    resolved = null;
    statusText.textContent = '';
    columnPreview.replaceChildren();
    mappingArea.replaceChildren();
    mappingArea.hidden = true;
    renameArea.replaceChildren();
    rowsPreview.replaceChildren();
    updateButtons();
  }

  /** Parse all rows with the current mapping and show the first 20. */
  function parseRows(): void {
    if (dataRows.length === 0) {
      statusText.textContent = 'Preview the CSV first.';
      return;
    }
    try {
      const rows: CsvRow[] = dataRows.map((row) =>
        mapCsvRow(row, readMapping(mappingArea), readRenames(renameArea)),
      );
      resolved = rows;
      renderTable(rowsPreview, rows.slice(0, 20));
      statusText.textContent = `${rows.length} row(s) ready to import.`;
      options.setStatus(
        'CSV rows parsed. Review them before importing.',
        'success',
      );
    } catch (error) {
      resolved = null;
      rowsPreview.replaceChildren();
      const message: string =
        error instanceof Error ? error.message : 'Could not parse CSV rows.';
      statusText.textContent = message;
      options.setStatus(message, 'error');
    }
    updateButtons();
  }

  fileInput.addEventListener('change', clear);

  previewButton.addEventListener('click', async (): Promise<void> => {
    const file: File | undefined = fileInput.files?.[0];
    if (file === undefined) {
      statusText.textContent = 'Choose a .csv file first.';
      return;
    }
    options.setBusy(true);
    statusText.textContent = 'Reading CSV...';
    try {
      const parsed = parseCsv(await file.text());
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        throw new Error('CSV needs a header row and at least one data row.');
      }
      headers = parsed.headers;
      dataRows = parsed.rows;
      resolved = null;
      renderColumnPreview(columnPreview, headers, dataRows);
      renderMapping(
        mappingArea,
        renameArea,
        headers,
        dataRows,
        options.getExistingAccountNames(),
      );
      rowsPreview.replaceChildren();
      statusText.textContent = `Found ${headers.length} column(s), ${dataRows.length} row(s). Review the mapping.`;
      options.setStatus('CSV preview ready. Choose mapping next.', 'success');
    } catch (error) {
      clear();
      statusText.textContent =
        error instanceof Error ? error.message : 'Could not read CSV.';
      options.setStatus(statusText.textContent, 'error');
    } finally {
      options.setBusy(false);
    }
  });

  mappingArea.addEventListener('change', (): void => {
    resolved = null;
    renderRenames(
      mappingArea,
      renameArea,
      dataRows,
      options.getExistingAccountNames(),
    );
    rowsPreview.replaceChildren();
    updateButtons();
  });
  renameArea.addEventListener('input', (): void => {
    resolved = null;
    rowsPreview.replaceChildren();
    updateButtons();
  });
  applyButton.addEventListener('click', parseRows);

  commitButton.addEventListener('click', async (): Promise<void> => {
    if (resolved === null || uiBusy) return;
    const mode: 'replace' | 'merge' =
      modeSelect.value === 'merge' ? 'merge' : 'replace';
    const question: string =
      mode === 'replace'
        ? 'Replace your current accounts, parties, categories, and transactions with this CSV? Export a backup first if you need it.'
        : 'Add these CSV rows to your current data?';
    if (!window.confirm(question)) return;

    options.setBusy(true);
    statusText.textContent = 'Importing CSV...';
    try {
      const result = await options.database.importCsv(mode, resolved);
      await options.refreshAll();
      statusText.textContent =
        `Imported ${result.imported} transaction(s); ` +
        `skipped ${result.skippedDuplicates} possible duplicate(s); ` +
        `added ${result.accountsCreated} account(s), ` +
        `${result.partiesCreated} party/parties, and ` +
        `${result.categoriesCreated} category/categories.`;
      options.setStatus('CSV import complete.', 'success');
      fileInput.value = '';
      clear();
      statusText.textContent =
        `Imported ${result.imported} transaction(s); ` +
        `skipped ${result.skippedDuplicates} possible duplicate(s).`;
    } catch (error) {
      statusText.textContent =
        error instanceof Error ? error.message : 'CSV import failed.';
      options.setStatus(statusText.textContent, 'error');
    } finally {
      options.setBusy(false);
    }
  });

  updateButtons();
  return {
    setBusy(value: boolean): void {
      uiBusy = value;
      updateButtons();
    },
  };
}
