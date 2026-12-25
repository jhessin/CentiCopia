/**
 * Database contract for party aliases, name resolution, provenance, backups,
 * and the v8 -> v9 migration. Uses in-memory SQLite with the real schema.
 */

import { describe, expect, it } from 'vitest';
import sqlite3InitModule, { type Database } from '@sqlite.org/sqlite-wasm';
import schema from '../database/schema.sql?raw';
import { applyCsvImport } from '../src/db/csvImport';
import { applyMigration9 } from '../src/db/migration9';
import {
  handleGetParties,
  handleRemoveParty,
  handleUpdateParty,
} from '../src/db/handlers/parties';
import { handleGetExportData } from '../src/db/handlers/export';
import { handleApplyImport } from '../src/db/handlers/import';
import { insertTransaction } from '../src/db/transactions';
import type { CsvRow } from '../src/core/csv';
import type { Party } from '../src/db/types';

async function openDatabase(): Promise<Database> {
  const sqlite3 = await sqlite3InitModule();
  const db = new sqlite3.oo1.DB(':memory:', 'ct');
  db.exec(schema);
  return db;
}

function getParties(db: Database): Party[] {
  const response = handleGetParties(db, { type: 'getParties', id: 1 });
  if (response.type !== 'parties') throw new Error('Unexpected response');
  return response.parties;
}

function csvRow(partyName: string, memo: string): CsvRow {
  return {
    date: '2026-01-02',
    accountName: 'Checking',
    transferAccountName: null,
    partyName,
    categoryName: null,
    amountCents: 1000,
    direction: -1,
    status: 'posted',
    memo,
    balanceCents: null,
  };
}

describe('party aliases', () => {
  it('resolves display names and aliases during CSV import and records source names', async () => {
    const db = await openDatabase();
    db.exec({
      sql: `INSERT INTO parties (id, name) VALUES ('p1', 'Acme LLC')`,
    });
    db.exec({
      sql: `INSERT INTO party_aliases (party_id, name) VALUES ('p1', 'Acme Corp')`,
    });

    const result = applyCsvImport(db, 'merge', [
      csvRow('  acme corp ', 'Old label'),
      csvRow('Acme LLC', 'Current label'),
      csvRow('Brand New Co', 'New label'),
    ]);

    expect(result.partiesCreated).toBe(1);
    expect(getParties(db).map((p) => p.name)).toEqual([
      'Acme LLC',
      'Brand New Co',
    ]);
    const rows: unknown[] = db.selectObjects(
      'SELECT party_id, party_name, memo FROM transactions ORDER BY memo',
    );
    expect(rows).toEqual([
      { party_id: 'p1', party_name: 'Acme LLC', memo: 'Current label' },
      {
        party_id: expect.any(String),
        party_name: 'Brand New Co',
        memo: 'New label',
      },
      { party_id: 'p1', party_name: 'Acme Corp', memo: 'Old label' },
    ]);
  });

  it('reuses an alias for manual transaction entry', async () => {
    const db = await openDatabase();
    db.exec({
      sql: `INSERT INTO parties (id, name) VALUES ('p1', 'Acme LLC')`,
    });
    db.exec({
      sql: `INSERT INTO party_aliases (party_id, name) VALUES ('p1', 'Acme Corp')`,
    });

    insertTransaction(db, {
      kind: 'expense',
      occurredOn: '2026-02-01',
      amountCents: 500,
      status: 'posted',
      accountId: '00000000-0000-4000-8000-000000000201',
      partyName: '  acme corp  ',
    });

    const rows: unknown[] = db.selectObjects(
      'SELECT party_id, party_name FROM transactions',
    );
    expect(rows).toEqual([{ party_id: 'p1', party_name: 'Acme Corp' }]);
  });

  it('adds the old display name as an alias on rename and keeps existing aliases', async () => {
    const db = await openDatabase();
    db.exec({
      sql: `INSERT INTO parties (id, name) VALUES ('p1', 'Acme Corp')`,
    });

    const response = handleUpdateParty(db, {
      type: 'updateParty',
      id: 1,
      partyId: 'p1',
      input: { name: 'Acme LLC', aliases: ['ACME CORP.', 'Acme'] },
    });
    if (response.type !== 'partyUpdated')
      throw new Error('Unexpected response');

    expect(response.party.name).toBe('Acme LLC');
    expect(response.party.aliases).toEqual(['Acme', 'Acme Corp', 'ACME CORP.']);

    // The former display name now resolves via aliases, without creating a party.
    const result = applyCsvImport(db, 'merge', [
      csvRow('Acme Corp', 'Old label'),
    ]);
    expect(result.partiesCreated).toBe(0);
    expect(db.selectValue('SELECT party_id FROM transactions')).toBe('p1');
  });

  it('blocks aliases that conflict with other party names or aliases', async () => {
    const db = await openDatabase();
    db.exec({
      sql: `INSERT INTO parties (id, name) VALUES ('p1', 'Acme LLC'), ('p2', 'Other Co')`,
    });
    db.exec({
      sql: `INSERT INTO party_aliases (party_id, name) VALUES ('p2', 'Other Ltd')`,
    });

    expect(() =>
      handleUpdateParty(db, {
        type: 'updateParty',
        id: 1,
        partyId: 'p1',
        input: { name: 'Acme LLC', aliases: ['other co'] },
      }),
    ).toThrow(/already used by a party/);
    expect(() =>
      handleUpdateParty(db, {
        type: 'updateParty',
        id: 2,
        partyId: 'p1',
        input: { name: 'Acme LLC', aliases: ['Other LTD'] },
      }),
    ).toThrow(/already used by a party/);
    expect(getParties(db).find((p) => p.id === 'p1')?.aliases).toEqual([]);
  });

  it('deletes aliases when an unused party is removed', async () => {
    const db = await openDatabase();
    db.exec({
      sql: `INSERT INTO parties (id, name) VALUES ('p1', 'Acme LLC')`,
    });
    db.exec({
      sql: `INSERT INTO party_aliases (party_id, name) VALUES ('p1', 'Acme Corp')`,
    });
    handleRemoveParty(db, { type: 'removeParty', id: 1, partyId: 'p1' });
    expect(db.selectValue('SELECT count(*) FROM party_aliases')).toBe(0);
  });

  it('round-trips aliases through backup export and import', async () => {
    const db = await openDatabase();
    db.exec({
      sql: `INSERT INTO parties (id, name) VALUES ('p1', 'Acme LLC')`,
    });
    db.exec({
      sql: `INSERT INTO party_aliases (party_id, name) VALUES ('p1', 'Acme Corp')`,
    });

    const exported = handleGetExportData(db, { type: 'getExportData', id: 1 });
    if (exported.type !== 'exportData') throw new Error('Unexpected response');
    expect(exported.data.parties[0].aliases).toEqual(['Acme Corp']);

    handleApplyImport(db, { type: 'applyImport', id: 2, data: exported.data });
    expect(getParties(db)[0].aliases).toEqual(['Acme Corp']);

    // Backups from before aliases existed still import cleanly.
    const legacy = structuredClone(exported.data);
    for (const party of legacy.parties)
      delete (party as Partial<Party>).aliases;
    handleApplyImport(db, { type: 'applyImport', id: 3, data: legacy });
    expect(getParties(db)[0].aliases).toEqual([]);
  });

  it('migrates a version-8 database without losing parties or transactions', async () => {
    const sqlite3 = await sqlite3InitModule();
    const db = new sqlite3.oo1.DB(':memory:', 'ct');
    db.exec(`
      PRAGMA user_version = 8;
      CREATE TABLE parties (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT, email TEXT,
        address_line1 TEXT, address_line2 TEXT,
        city TEXT, state TEXT, zip TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE transactions (
        id TEXT PRIMARY KEY,
        occurred_on TEXT NOT NULL,
        party_id TEXT, memo TEXT,
        status TEXT NOT NULL DEFAULT 'posted',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO parties (id, name) VALUES ('p1', 'Acme Corp');
      INSERT INTO transactions (id, occurred_on, party_id, memo)
      VALUES ('t1', '2026-01-01', 'p1', 'Old');
    `);

    applyMigration9(db);
    expect(db.selectValue('PRAGMA user_version')).toBe(9);
    applyMigration9(db); // idempotent
    expect(
      db.selectValue('SELECT name FROM parties WHERE id = ?', ['p1']),
    ).toBe('Acme Corp');
    expect(
      db.selectValue('SELECT party_name FROM transactions WHERE id = ?', [
        't1',
      ]),
    ).toBeNull();
    db.exec({
      sql: `INSERT INTO party_aliases (party_id, name) VALUES ('p1', 'Acme')`,
    });
    expect(getParties(db)[0].aliases).toEqual(['Acme']);
  });
});
