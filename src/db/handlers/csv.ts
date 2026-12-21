/**
 * CSV import handler for the worker. Input: importCsv request with parsed rows.
 * Output: csvImportResult response with the import report. Side effects:
 * writes rows through the existing CSV import module.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';
import type { DatabaseRequest, DatabaseResponse } from '../protocol';
import { applyCsvImport } from '../csvImport';

/**
 * Delegate CSV rows to the import module and wrap its report for the caller.
 * Inputs: open database and typed importCsv request. Output: DatabaseResponse.
 */
export function handleImportCsv(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'importCsv' }>,
): DatabaseResponse {
  const result = applyCsvImport(db, request.mode, request.rows);
  return { id: request.id, type: 'csvImportResult', result };
}
