/**
 * Database initialization for the worker. Input: none (opens the OPFS-backed
 * SQLite file). Output: a DatabaseContext, either with a ready database or in
 * recovery state. Side effects: creates the schema on first run, migrates,
 * and quarantines an invalid existing database — it never deletes one.
 * (Before Phase 0 this file deleted an invalid database and started over;
 * that silent data loss is the bug cloud_sync_spec.md §4 fixes first.)
 */

import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import type { Database, SAHPoolUtil } from '@sqlite.org/sqlite-wasm';
import {
  createFreshDatabase,
  DATABASE_PATH,
  type DatabaseContext,
} from './context';
import { applyMigration9 } from './migration9';
import { isSchemaValid } from './schemaCheck';
import { classifyStartup, quarantineFileName } from './snapshotCheck';
import type { RecoveryInfo } from './types';

/**
 * Copy the current main database file aside under a quarantine name.
 * Inputs: pool, the still-open database if there is one, and why.
 * Output: recovery info for the UI. Side effects: closes the database and
 * writes the quarantine copy. If the pool refuses the bytes (importDb only
 * accepts things that look like databases, and a corrupt file may not), the
 * original file is left untouched at the main path and flagged in-place so
 * nothing overwrites it before the user can download it.
 */
async function quarantineDatabase(
  pool: SAHPoolUtil,
  openDb: Database | null,
  reason: string,
): Promise<RecoveryInfo> {
  // Read the bytes while the file is still open if possible; exportFile is
  // documented to throw for names not in active use, so retry after closing.
  let bytes: Uint8Array | null = null;
  try {
    bytes = pool.exportFile(DATABASE_PATH);
  } catch {
    bytes = null;
  }
  try {
    openDb?.close();
  } catch {
    // A database that failed to open may also fail to close; ignore.
  }
  if (bytes === null) {
    try {
      bytes = pool.exportFile(DATABASE_PATH);
    } catch {
      bytes = null;
    }
  }

  const message =
    'Your saved database could not be opened, so CentiCopia has set it ' +
    'aside untouched instead of deleting or replacing it. ' +
    `(${reason}) You can restore from a backup file, download the ` +
    'set-aside file, or start fresh.';

  if (bytes !== null) {
    const name = quarantineFileName(new Date());
    try {
      await pool.importDb(name, bytes);
      return { message, quarantineFileName: name, quarantinedInPlace: false };
    } catch {
      // Fall through to in-place: the bytes are too damaged for the pool to
      // accept as a database, so the original file stays where it is.
    }
  }
  return {
    message,
    quarantineFileName: DATABASE_PATH,
    quarantinedInPlace: true,
  };
}

/**
 * Open the local database, or enter recovery state if it is unusable.
 * Inputs: none. Output: the worker context. A brand-new empty file gets the
 * schema; a valid file is migrated; a file with content that fails the
 * schema check (or cannot be opened at all) is quarantined.
 */
export async function initializeDatabase(): Promise<DatabaseContext> {
  const sqlite3 = await sqlite3InitModule();
  const pool = await sqlite3.installOpfsSAHPoolVfs({});
  // Snapshot work needs extra pool slots (temp snapshot, validation copy,
  // pre-restore copy, quarantine) beyond the default capacity of 6, which
  // is sized for one database and its journal. This only grows the pool.
  try {
    await pool.reserveMinimumCapacity(12);
  } catch {
    // Capacity is an optimization for snapshot features; startup must not
    // fail because the pool could not grow.
  }

  const context: DatabaseContext = {
    pool,
    db: null,
    schemaVersion: 0,
    recovery: null,
    quarantineDownloaded: false,
  };

  let db: Database | null = null;
  try {
    db = new pool.OpfsSAHPoolDb(DATABASE_PATH);
    const pageCount = Number(db.selectValue('PRAGMA page_count'));
    const decision = classifyStartup({
      pageCount,
      schemaValid: pageCount > 0 && isSchemaValid(db),
    });

    if (decision === 'create-fresh') {
      db.close();
      context.db = createFreshDatabase(pool);
    } else if (decision === 'open') {
      applyMigration9(db);
      context.db = db;
    } else {
      context.recovery = await quarantineDatabase(
        pool,
        db,
        'The database structure did not match what this version expects.',
      );
      return context;
    }
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    context.recovery = await quarantineDatabase(
      pool,
      db,
      `Opening it failed: ${detail}`,
    );
    return context;
  }

  context.schemaVersion = Number(context.db.selectValue('PRAGMA user_version'));
  return context;
}
