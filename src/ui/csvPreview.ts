/**
 * DOM rendering helpers for the CSV screen. Inputs are the CSV preview
 * containers and parsed data; outputs are the mapping and rename values the
 * import controller uses. No database or application state lives here.
 */

import { CSV_COLUMNS, type CsvColumn, type CsvRow } from '../core/csv';
import { findExactName, findNearName } from '../core/names';

function appendText(parent: HTMLElement, text: string): void {
  const node: HTMLDivElement = document.createElement('div');
  node.textContent = text;
  parent.append(node);
}

/** Guess a starting mapping from common bank column headings. */
export function guessColumn(header: string): CsvColumn {
  const name: string = header.toLowerCase();
  if (name.includes('transfer') || name.includes('destination'))
    return 'transferAccount';
  if (name.includes('date')) return 'date';
  if (name.includes('debit')) return 'debit';
  if (name.includes('credit')) return 'credit';
  if (name.includes('balance') || name.includes('running total'))
    return 'balance';
  if (name.includes('amount')) return 'amount';
  if (name.includes('account')) return 'account';
  if (name.includes('party') || name.includes('payee')) return 'party';
  if (name.includes('category')) return 'category';
  if (name.includes('status')) return 'status';
  if (name.includes('memo') || name.includes('description')) return 'memo';
  return 'ignore';
}

/** Show the file's columns and two sample rows before mapping. */
export function renderColumnPreview(
  target: HTMLElement,
  headers: readonly string[],
  dataRows: readonly string[][],
): void {
  target.replaceChildren();
  appendText(target, `Columns: ${headers.join(', ')}`);
  appendText(target, 'Sample rows:');
  dataRows.slice(0, 2).forEach((row, index) => {
    appendText(target, `Row ${index + 1}: ${row.join(' | ')}`);
  });
}

/** Draw one select per CSV column, with a plain-language label per choice. */
export function renderMapping(
  target: HTMLElement,
  renameArea: HTMLElement,
  headers: readonly string[],
  dataRows: readonly string[][],
  existingNames: readonly string[],
): void {
  target.replaceChildren();
  appendText(target, 'Map each column:');
  headers.forEach((header, index) => {
    const label: HTMLLabelElement = document.createElement('label');
    label.textContent = `${header || `Column ${index + 1}`} → `;
    const select: HTMLSelectElement = document.createElement('select');
    select.dataset.col = String(index);
    for (const column of CSV_COLUMNS) {
      const option: HTMLOptionElement = document.createElement('option');
      option.value = column;
      option.textContent =
        column === 'transferAccount'
          ? 'Transfer account'
          : column.charAt(0).toUpperCase() + column.slice(1);
      select.append(option);
    }
    select.value = guessColumn(header);
    label.append(select);
    target.append(label);
  });
  target.hidden = false;
  renderRenames(target, renameArea, dataRows, existingNames);
}

/** Read the mapping selects in column order. */
export function readMapping(target: HTMLElement): CsvColumn[] {
  return Array.from(
    target.querySelectorAll<HTMLSelectElement>('select[data-col]'),
  ).map((select) => select.value as CsvColumn);
}

/**
 * Draw rename inputs for values in account or transfer-account columns.
 * The caller passes the current data rows; nothing is stored here.
 */
export function renderRenames(
  mappingArea: HTMLElement,
  target: HTMLElement,
  dataRows: readonly string[][],
  existingNames: readonly string[],
): void {
  target.replaceChildren();
  const mapping: CsvColumn[] = readMapping(mappingArea);
  const indexes: number[] = mapping
    .map((column, index) =>
      column === 'account' || column === 'transferAccount' ? index : -1,
    )
    .filter((index) => index >= 0);
  const values: Set<string> = new Set();
  for (const row of dataRows) {
    for (const index of indexes) {
      const value: string = row[index]?.trim() ?? '';
      if (value.length > 0) values.add(value);
    }
  }
  if (values.size === 0) return;

  // Warn once per near match; an exact match is already the shared reuse rule.
  for (const value of Array.from(values).sort()) {
    const exact: string | undefined = findExactName(existingNames, value);
    const near: string | undefined =
      exact === undefined ? findNearName(existingNames, value) : undefined;
    if (near !== undefined) {
      appendText(
        target,
        `"${value}" is very similar to existing account "${near}". ` +
          'Rename it below if you mean a different account.',
      );
    }
  }

  appendText(target, 'Rename CSV account names (blank keeps the original):');
  for (const value of Array.from(values).sort()) {
    const label: HTMLLabelElement = document.createElement('label');
    label.textContent = `${value} → `;
    const input: HTMLInputElement = document.createElement('input');
    input.type = 'text';
    input.value = value;
    input.dataset.originalAccount = value;
    label.append(input);
    target.append(label);
  }
}

/** Read accepted renames; a blank input means keep the original CSV name. */
export function readRenames(target: HTMLElement): Map<string, string> {
  const renames: Map<string, string> = new Map();
  for (const input of Array.from(
    target.querySelectorAll<HTMLInputElement>('input[data-original-account]'),
  )) {
    const original: string = input.dataset.originalAccount ?? '';
    if (original.length > 0) {
      renames.set(original, input.value.trim() || original);
    }
  }
  return renames;
}

/** Draw the first parsed rows as a table using textContent only. */
export function renderTable(
  target: HTMLElement,
  rows: readonly CsvRow[],
): void {
  target.replaceChildren();
  appendText(target, `Parsed preview (first ${rows.length} row(s)):`);
  const table: HTMLTableElement = document.createElement('table');
  const headings: string[] = [
    'Date',
    'Account',
    'Transfer account',
    'Party',
    'Category',
    'Amount',
    'Balance',
    'Status',
    'Memo',
  ];
  const headerRow: HTMLTableRowElement = table.insertRow();
  for (const heading of headings) headerRow.insertCell().textContent = heading;
  for (const row of rows) {
    const cells: string[] = [
      row.date,
      row.accountName,
      row.transferAccountName ?? '',
      row.partyName ?? '',
      row.categoryName ?? '',
      `${(row.amountCents / 100).toFixed(2)} ${row.direction < 0 ? 'out' : 'in'}`,
      row.balanceCents === null ? '' : (row.balanceCents / 100).toFixed(2),
      row.status,
      row.memo ?? '',
    ];
    const tableRow: HTMLTableRowElement = table.insertRow();
    for (const value of cells) tableRow.insertCell().textContent = value;
  }
  target.append(table);
}
