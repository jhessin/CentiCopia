/**
 * Database initialization for the worker. Input: none (opens OPFS-backed
 * SQLite). Output: a ready Database and schema version. Side effect: may
 * recreate the DB file when schema is invalid for this app version.
 */

import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import type { Database } from '@sqlite.org/sqlite-wasm';
import schemaV1 from '../../database/schema.sql?raw';
import { applyMigration9 } from './migration9';

function isSchemaValid(db: Database): boolean {
  try {
    const hasParties = db.selectValue(
      "SELECT count(*) FROM sqlite_master WHERE type='table' AND name='parties'",
    );
    if (Number(hasParties) !== 1) return false;
    const hasIsDefault = db.selectValue(
      "SELECT count(*) FROM pragma_table_info('categories') WHERE name='is_default'",
    );
    if (Number(hasIsDefault) !== 1) return false;
    const hasPayee = db.selectValue(
      "SELECT count(*) FROM pragma_table_info('transactions') WHERE name='payee'",
    );
    if (Number(hasPayee) !== 0) return false;
    const hasPartyId = db.selectValue(
      "SELECT count(*) FROM pragma_table_info('transactions') WHERE name='party_id'",
    );
    if (Number(hasPartyId) !== 1) return false;
    return true;
  } catch {
    return false;
  }
}

export async function initializeDatabase(): Promise<{
  db: Database;
  schemaVersion: number;
}> {
  const sqlite3 = await sqlite3InitModule();
  const pool = await sqlite3.installOpfsSAHPoolVfs({});
  const databasePath: string = '/centicopia.sqlite3';

  let db = new pool.OpfsSAHPoolDb(databasePath);

  try {
    const valid = isSchemaValid(db);
    if (!valid) {
      db.close();
      try {
        (pool as any).removeVfsFile?.(databasePath);
      } catch {
        // ignore if not supported
      }
      db = new pool.OpfsSAHPoolDb(databasePath);
      db.exec(schemaV1);
      db.exec('PRAGMA user_version = 9');
    }

    applyMigration9(db);

    const schemaVersion: number = Number(db.selectValue('PRAGMA user_version'));
    return { db, schemaVersion };
  } catch (error) {
    db.close();
    throw error;
  }
}
