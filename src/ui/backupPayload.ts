/**
 * Pure JSON backup helpers. Inputs: parsed backup objects and export data.
 * Outputs: preview text, import payloads, and download payloads. No DOM or DB
 * access, so the validation rules are easy to unit test.
 */

import type { ExportData } from '../db/types';

/** The four arrays shown in the import preview line. */
interface PreviewData {
  accounts?: unknown[];
  parties?: unknown[];
  categories?: unknown[];
  transactions?: unknown[];
}

/**
 * Validate the shape needed to preview a backup file.
 * Input: parsed JSON object. Output: its data object. Throws with the original
 * user-facing messages for an invalid version or missing data.
 */
export function validateBackupForPreview(
  parsed: Record<string, unknown>,
): PreviewData {
  const fv = parsed.formatVersion;
  if (typeof fv !== 'number') {
    throw new Error('This file is missing a valid version number.');
  }
  if (fv > 1) {
    throw new Error(
      'This backup was made by a newer version of CentiCopia. Update the app to import it.',
    );
  }
  const data = parsed.data as PreviewData | undefined;
  if (!data || typeof data !== 'object') {
    throw new Error('This file does not look like a CentiCopia export.');
  }
  return data;
}

/**
 * Build the human-readable preview count line.
 * Input: validated data object. Output: counts sentence shown before applying.
 */
export function backupPreviewMessage(data: PreviewData): string {
  return (
    `Preview (not applied yet): ${data.accounts?.length ?? 0} accounts, ` +
    `${data.parties?.length ?? 0} parties, ${data.categories?.length ?? 0} categories, ` +
    `${data.transactions?.length ?? 0} transactions.`
  );
}

/**
 * Normalize a previewed file into the payload sent to the worker.
 * Input: parsed JSON object. Output: ExportData with empty arrays for missing
 * or malformed lists. Throws if data is missing.
 */
export function buildImportPayload(
  parsed: Record<string, unknown>,
): ExportData {
  const payload = parsed as {
    formatVersion: number;
    data?: {
      accounts?: unknown[];
      parties?: unknown[];
      categories?: unknown[];
      transactions?: unknown[];
    };
  };
  const dataObj = payload.data;
  if (!dataObj || typeof dataObj !== 'object') {
    throw new Error('This file does not look like a CentiCopia export.');
  }
  return {
    formatVersion: payload.formatVersion,
    accounts: Array.isArray(dataObj.accounts) ? dataObj.accounts : [],
    parties: Array.isArray(dataObj.parties) ? dataObj.parties : [],
    categories: Array.isArray(dataObj.categories) ? dataObj.categories : [],
    transactions: Array.isArray(dataObj.transactions)
      ? dataObj.transactions
      : [],
  } as ExportData;
}

/**
 * Wrap export data in the downloaded JSON envelope.
 * Input: ExportData from the worker. Output: object to JSON.stringify.
 */
export function buildExportPayload(data: ExportData): Record<string, unknown> {
  return {
    formatVersion: data.formatVersion,
    exportedAt: new Date().toISOString(),
    app: { name: 'CentiCopia', exportSource: 'web' as const },
    data: {
      accounts: data.accounts,
      parties: data.parties,
      categories: data.categories,
      transactions: data.transactions,
    },
  };
}
