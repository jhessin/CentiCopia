/**
 * Plain-language wording for database-file download and restore.
 * Inputs: validation results and file facts. Outputs: sentences the UI shows.
 * Pure functions with no DOM or database access, unit tested directly, so
 * the exact words a user reads before replacing their data are pinned down.
 */

import type { SnapshotValidation } from '../db/types';

/**
 * Format a byte count the way a person would say it.
 * Input: bytes. Output: short text like "812 KB" or "1.4 MB".
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Describe a validated file for the restore preview.
 * Input: the worker's validation result. Output: one or two sentences.
 * Invalid files show the worker's plain-language reason unchanged.
 */
export function snapshotPreviewMessage(validation: SnapshotValidation): string {
  if (!validation.valid) {
    return validation.reason ?? 'That file cannot be restored.';
  }
  const counts =
    validation.accountCount !== undefined &&
    validation.transactionCount !== undefined
      ? ` It holds ${validation.accountCount} accounts and ` +
        `${validation.transactionCount} transactions.`
      : '';
  return (
    `This looks like a good CentiCopia database file ` +
    `(${formatFileSize(validation.sizeBytes)}, schema ` +
    `${validation.schemaVersion ?? 'unknown'}).${counts} ` +
    'Nothing has changed yet.'
  );
}

/**
 * The confirmation question before a restore replaces current data.
 * Input: whether a pre-restore copy will be kept. Output: the question.
 */
export function snapshotRestoreConfirmMessage(
  keepsPreRestoreCopy: boolean,
): string {
  const kept = keepsPreRestoreCopy
    ? 'A copy of your current database is kept in the browser first.'
    : 'The set-aside database file is kept as it was found.';
  return (
    'Replace your current data with this database file? ' +
    `${kept} Your current accounts and transactions will be replaced.`
  );
}

/**
 * Confirm a finished download in plain words.
 * Inputs: file size and schema version. Output: one sentence.
 */
export function snapshotDownloadedMessage(
  sizeBytes: number,
  schemaVersion: number,
): string {
  return (
    `Database file downloaded (${formatFileSize(sizeBytes)}, ` +
    `schema ${schemaVersion}). Keep it somewhere safe; restoring it ` +
    'brings back exactly this data.'
  );
}
