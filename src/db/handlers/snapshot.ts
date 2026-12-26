/**
 * Snapshot commands for the worker: export the live database as one SQLite
 * file, validate a candidate file, restore it, and the recovery actions.
 * Inputs: the shared DatabaseContext and typed requests. Outputs: typed
 * responses; file bytes move as transferable ArrayBuffers. A candidate file
 * is never swapped in on trust — validate first, keep a pre-restore copy,
 * then replace (cloud_sync_spec.md §4).
 */

import {
  createFreshDatabase,
  DATABASE_PATH,
  PRE_RESTORE_PATH,
  SNAPSHOT_TMP_PATH,
  type DatabaseContext,
} from '../context';
import { applyMigration9 } from '../migration9';
import type { DatabaseRequest, DatabaseResponse } from '../protocol';
import { isSchemaValid } from '../schemaCheck';
import {
  ensureQuarantineSafe,
  unlinkQuietly,
  validateSnapshotBytes,
} from './snapshotValidate';

/** Copy bytes into a standalone ArrayBuffer that can be transferred. */
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.slice().buffer as ArrayBuffer;
}

/**
 * Export a consistent snapshot of the live database.
 * Inputs: context and request. Output: snapshotExported response with the
 * file bytes. VACUUM INTO writes a complete, compacted copy while the live
 * database stays usable; the temp file is removed after reading.
 */
export function handleExportSnapshot(
  context: DatabaseContext,
  request: Extract<DatabaseRequest, { type: 'exportSnapshot' }>,
): DatabaseResponse {
  if (context.db === null) {
    throw new Error('The database needs recovery before it can be backed up.');
  }
  unlinkQuietly(context, SNAPSHOT_TMP_PATH);
  try {
    context.db.exec(`VACUUM INTO '${SNAPSHOT_TMP_PATH}'`);
    const bytes = context.pool.exportFile(SNAPSHOT_TMP_PATH);
    return {
      id: request.id,
      type: 'snapshotExported',
      bytes: toArrayBuffer(bytes),
      schemaVersion: context.schemaVersion,
      sizeBytes: bytes.length,
    };
  } finally {
    unlinkQuietly(context, SNAPSHOT_TMP_PATH);
  }
}

/**
 * Validate a candidate file for the restore preview.
 * Inputs: context and request with bytes. Output: snapshotValidated response.
 */
export async function handleValidateSnapshot(
  context: DatabaseContext,
  request: Extract<DatabaseRequest, { type: 'validateSnapshot' }>,
): Promise<DatabaseResponse> {
  const validation = await validateSnapshotBytes(
    context,
    new Uint8Array(request.bytes),
  );
  return { id: request.id, type: 'snapshotValidated', validation };
}

/**
 * Restore a validated snapshot over the live database.
 * Inputs: context and request with bytes. Output: snapshotRestored response.
 * Side effects: keeps the previous database as the pre-restore copy (one
 * slot, replaced each restore), swaps the file, reopens, and migrates. If
 * the restored file somehow fails after the swap, the pre-restore copy is
 * put back and the error says so.
 */
export async function handleRestoreSnapshot(
  context: DatabaseContext,
  request: Extract<DatabaseRequest, { type: 'restoreSnapshot' }>,
): Promise<DatabaseResponse> {
  const bytes = new Uint8Array(request.bytes);
  const validation = await validateSnapshotBytes(context, bytes);
  if (!validation.valid) {
    throw new Error(validation.reason ?? 'That file cannot be restored.');
  }
  await ensureQuarantineSafe(context);

  let keptPreRestore = false;
  if (context.db !== null) {
    unlinkQuietly(context, PRE_RESTORE_PATH);
    context.db.exec(`VACUUM INTO '${PRE_RESTORE_PATH}'`);
    keptPreRestore = true;
    context.db.close();
    context.db = null;
  }

  try {
    // Identical name string as the open call, or SAHPool would store this
    // as a different file and the app would open an empty database.
    await context.pool.importDb(DATABASE_PATH, bytes);
    const db = new context.pool.OpfsSAHPoolDb(DATABASE_PATH);
    applyMigration9(db);
    if (!isSchemaValid(db)) {
      db.close();
      throw new Error('The restored database did not pass the schema check.');
    }
    context.db = db;
    context.recovery = null;
    context.schemaVersion = Number(db.selectValue('PRAGMA user_version'));
    return {
      id: request.id,
      type: 'snapshotRestored',
      schemaVersion: context.schemaVersion,
      keptPreRestore,
    };
  } catch (error: unknown) {
    // Roll back to the pre-restore copy so a failed restore changes nothing.
    if (keptPreRestore) {
      try {
        const previous = context.pool.exportFile(PRE_RESTORE_PATH);
        await context.pool.importDb(DATABASE_PATH, previous);
        context.db = new context.pool.OpfsSAHPoolDb(DATABASE_PATH);
        context.schemaVersion = Number(
          context.db.selectValue('PRAGMA user_version'),
        );
      } catch {
        context.db = null;
      }
    }
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Restore failed and your previous database was put back. (${detail})`,
    );
  }
}

/**
 * Hand the quarantined file bytes to the UI for download.
 * Inputs: context and request. Output: quarantinedExported response.
 * Marks the quarantine as downloaded, which is what later allows an
 * in-place quarantined file to be replaced.
 */
export function handleExportQuarantined(
  context: DatabaseContext,
  request: Extract<DatabaseRequest, { type: 'exportQuarantined' }>,
): DatabaseResponse {
  if (context.recovery === null) {
    throw new Error('There is no set-aside database file to download.');
  }
  const bytes = context.pool.exportFile(context.recovery.quarantineFileName);
  context.quarantineDownloaded = true;
  return {
    id: request.id,
    type: 'quarantinedExported',
    bytes: toArrayBuffer(bytes),
    fileName: context.recovery.quarantineFileName.replace(/^\//, ''),
    sizeBytes: bytes.length,
  };
}

/**
 * Start fresh after recovery, only with the quarantine preserved.
 * Inputs: context and request. Output: freshStarted response. The UI owns
 * the typed confirmation phrase; the worker owns the safety rule that an
 * in-place quarantine must be copied aside or downloaded first.
 */
export async function handleStartFresh(
  context: DatabaseContext,
  request: Extract<DatabaseRequest, { type: 'startFresh' }>,
): Promise<DatabaseResponse> {
  if (context.recovery === null) {
    throw new Error('Start fresh is only available during recovery.');
  }
  await ensureQuarantineSafe(context);
  context.db = createFreshDatabase(context.pool);
  context.recovery = null;
  context.schemaVersion = Number(context.db.selectValue('PRAGMA user_version'));
  return {
    id: request.id,
    type: 'freshStarted',
    schemaVersion: context.schemaVersion,
  };
}
