/**
 * Shared worker state: the SAHPool, the open database (or recovery state),
 * and the pool file names every snapshot operation uses. Inputs: none.
 * Output: types and constants plus the fresh-database builder. Keeping the
 * mutable context in one object is what lets restore swap the database file
 * underneath the dispatcher without restarting the worker.
 */

import type { Database, SAHPoolUtil } from '@sqlite.org/sqlite-wasm';
import schemaV1 from '../../database/schema.sql?raw';
import { applyMigration9 } from './migration9';
import { SUPPORTED_SCHEMA_VERSION } from './snapshotCheck';
import type { RecoveryInfo } from './types';

/**
 * Pool file names. All are absolute paths, and the main name must be the
 * identical string for opening and for importDb: SAHPool stores the name it
 * is given, so a different spelling would silently be a different, empty
 * database (cloud_sync_spec.md §9 spike 2).
 */
export const DATABASE_PATH = '/centicopia.sqlite3';
export const SNAPSHOT_TMP_PATH = '/centicopia-snapshot-tmp.sqlite3';
export const VALIDATE_TMP_PATH = '/centicopia-validate-tmp.sqlite3';
export const PRE_RESTORE_PATH = '/centicopia-pre-restore.sqlite3';

/** Everything the worker handlers share. Mutated only by snapshot/recovery code. */
export interface DatabaseContext {
  pool: SAHPoolUtil;
  /** The open database, or null while startup recovery is unresolved. */
  db: Database | null;
  schemaVersion: number;
  /** Set when startup quarantined the local database; null otherwise. */
  recovery: RecoveryInfo | null;
  /** True once the user has downloaded the quarantined file this session. */
  quarantineDownloaded: boolean;
}

/**
 * Create a brand-new database with the current schema at the main path.
 * Input: the pool. Output: the open database. Side effect: unlinks any file
 * currently at the main path — callers must already have preserved whatever
 * was there (quarantine copy or a confirmed download).
 */
export function createFreshDatabase(pool: SAHPoolUtil): Database {
  try {
    pool.unlink(DATABASE_PATH);
  } catch {
    // No file there yet (first run) is the normal case, not an error.
  }
  const db = new pool.OpfsSAHPoolDb(DATABASE_PATH);
  db.exec(schemaV1);
  db.exec(`PRAGMA user_version = ${SUPPORTED_SCHEMA_VERSION}`);
  applyMigration9(db);
  return db;
}
