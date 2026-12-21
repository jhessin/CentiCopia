/**
 * Pure CSV result wording. Inputs: the worker's CsvImportResult. Outputs: the
 * strings shown in the import status line. No DOM or database access, so the
 * user-facing counts can be tested directly.
 */

import type { CsvImportResult } from '../db/types';

/**
 * Build the detailed success line shown just after a CSV import.
 * Input: CsvImportResult. Output: full sentence with every count.
 */
export function csvImportResultMessage(result: CsvImportResult): string {
  return (
    `Imported ${result.imported} transaction(s); ` +
    `skipped ${result.skippedDuplicates} possible duplicate(s); ` +
    `added ${result.accountsCreated} account(s), ` +
    `${result.partiesCreated} party/parties, and ` +
    `${result.categoriesCreated} category/categories.`
  );
}

/**
 * Build the short line left after the form is cleared.
 * Input: CsvImportResult. Output: sentence with import and duplicate counts.
 */
export function csvImportFinalMessage(result: CsvImportResult): string {
  return (
    `Imported ${result.imported} transaction(s); ` +
    `skipped ${result.skippedDuplicates} possible duplicate(s).`
  );
}
