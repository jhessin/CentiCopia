/**
 * Snapshot validation and quarantine safety for the worker. Inputs: the
 * shared DatabaseContext and candidate bytes. Outputs: plain-language
 * verdicts. A candidate file is never swapped in on trust — this file is
 * the gate every restore passes through (cloud_sync_spec.md §4).
 */

import {
  DATABASE_PATH,
  VALIDATE_TMP_PATH,
  type DatabaseContext,
} from '../context';
import { isSchemaValid } from '../schemaCheck';
import { checkSnapshotHeader, quarantineFileName } from '../snapshotCheck';
import type { SnapshotValidation } from '../types';

/** Remove a pool file if present; absence is not an error here. */
export function unlinkQuietly(context: DatabaseContext, path: string): void {
  try {
    context.pool.unlink(path);
  } catch {
    // Temp files may simply not exist yet.
  }
}

/**
 * Validate candidate snapshot bytes without touching the live database.
 * Inputs: context and bytes. Output: verdict with preview counts when the
 * file opens. Side effects: a temp pool file, removed before returning.
 * Pure header checks run first; then the file is opened as a temp database
 * for integrity_check and the same schema check startup uses.
 */
export async function validateSnapshotBytes(
  context: DatabaseContext,
  bytes: Uint8Array,
): Promise<SnapshotValidation> {
  const header = checkSnapshotHeader(bytes);
  if (!header.ok) {
    return {
      valid: false,
      reason: header.reason,
      schemaVersion: header.schemaVersion,
      sizeBytes: bytes.length,
    };
  }

  unlinkQuietly(context, VALIDATE_TMP_PATH);
  try {
    await context.pool.importDb(VALIDATE_TMP_PATH, bytes);
    const temp = new context.pool.OpfsSAHPoolDb(VALIDATE_TMP_PATH);
    try {
      const integrity = String(temp.selectValue('PRAGMA integrity_check'));
      if (integrity !== 'ok') {
        return {
          valid: false,
          reason:
            'This database file is damaged inside ' +
            `(integrity check: ${integrity}). Restore a different copy.`,
          schemaVersion: header.schemaVersion,
          sizeBytes: bytes.length,
        };
      }
      if (!isSchemaValid(temp)) {
        return {
          valid: false,
          reason:
            'This is a SQLite file, but not a CentiCopia database ' +
            '(its tables do not match). Choose a CentiCopia database file.',
          schemaVersion: header.schemaVersion,
          sizeBytes: bytes.length,
        };
      }
      return {
        valid: true,
        schemaVersion: Number(temp.selectValue('PRAGMA user_version')),
        sizeBytes: bytes.length,
        accountCount: Number(temp.selectValue('SELECT count(*) FROM accounts')),
        transactionCount: Number(
          temp.selectValue('SELECT count(*) FROM transactions'),
        ),
      };
    } finally {
      temp.close();
    }
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      valid: false,
      reason: `This database file could not be opened (${detail}).`,
      schemaVersion: header.schemaVersion,
      sizeBytes: bytes.length,
    };
  } finally {
    unlinkQuietly(context, VALIDATE_TMP_PATH);
  }
}

/**
 * Make sure replacing the main file cannot destroy the only copy of a
 * quarantined-in-place database. Inputs: context. Output: resolves when it
 * is safe to overwrite; throws a plain-language error otherwise. Safe means
 * a quarantine copy exists aside, or the user downloaded the file, or a
 * copy-aside succeeds now.
 */
export async function ensureQuarantineSafe(
  context: DatabaseContext,
): Promise<void> {
  const recovery = context.recovery;
  if (recovery === null || !recovery.quarantinedInPlace) return;
  if (context.quarantineDownloaded) return;
  try {
    const bytes = context.pool.exportFile(DATABASE_PATH);
    const name = quarantineFileName(new Date());
    await context.pool.importDb(name, bytes);
    recovery.quarantineFileName = name;
    recovery.quarantinedInPlace = false;
  } catch {
    throw new Error(
      'Download the set-aside database file first. It could not be copied ' +
        'aside inside the browser, so replacing it now could destroy the ' +
        'only copy.',
    );
  }
}
