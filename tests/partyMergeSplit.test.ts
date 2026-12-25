/**
 * Database contract for merging and splitting parties. Uses in-memory SQLite
 * with the real schema to verify alias ownership and transaction provenance.
 */

import { describe, expect, it } from 'vitest';
import sqlite3InitModule, { type Database } from '@sqlite.org/sqlite-wasm';
import schema from '../database/schema.sql?raw';
import { applyCsvImport } from '../src/db/csvImport';
import {
  handleMergeParties,
  handleSplitParty,
} from '../src/db/handlers/partyMergeSplit';
import { handleGetParties } from '../src/db/handlers/parties';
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

/** Import one row per name so every transaction records its source name. */
function importNames(db: Database, names: readonly string[]): void {
  applyCsvImport(
    db,
    'merge',
    names.map((name: string): CsvRow => csvRow(name, `for ${name}`)),
  );
}

/** Read each transaction's current party name alongside its provenance. */
function transactionParties(db: Database): unknown[] {
  return db.selectObjects(
    `SELECT t.party_name, p.name AS current_name
     FROM transactions t JOIN parties p ON p.id = t.party_id
     ORDER BY t.party_name`,
  );
}

describe('merge and split parties', () => {
  it('merges aliases and transactions and keeps the removed name as an alias', async () => {
    const db = await openDatabase();
    db.exec({
      sql: `INSERT INTO parties (id, name) VALUES ('p1', 'Acme LLC'), ('p2', 'Acme West')`,
    });
    db.exec({
      sql: `INSERT INTO party_aliases (party_id, name) VALUES
            ('p1', 'Acme Corp'), ('p2', 'Acme West Inc')`,
    });
    importNames(db, ['Acme LLC', 'Acme Corp', 'Acme West', 'Acme West Inc']);

    const response = handleMergeParties(db, {
      type: 'mergeParties',
      id: 1,
      keepId: 'p1',
      removeIds: ['p2'],
    });
    expect(response.type).toBe('partiesMerged');

    expect(getParties(db)).toEqual([
      {
        id: 'p1',
        name: 'Acme LLC',
        aliases: ['Acme Corp', 'Acme West', 'Acme West Inc'],
        phone: null,
        email: null,
        addressLine1: null,
        addressLine2: null,
        city: null,
        state: null,
        zip: null,
        createdAt: expect.any(String),
      },
    ]);
    expect(
      transactionParties(db).every(
        (row) => (row as { current_name: string }).current_name === 'Acme LLC',
      ),
    ).toBe(true);

    // Future imports using the old label still reuse the kept party.
    const result = applyCsvImport(db, 'merge', [csvRow('Acme West', 'new')]);
    expect(result.partiesCreated).toBe(0);
  });

  it('splits selected aliases and moves their provenance-matched transactions', async () => {
    const db = await openDatabase();
    db.exec({
      sql: `INSERT INTO parties (id, name) VALUES ('p1', 'Acme LLC')`,
    });
    db.exec({
      sql: `INSERT INTO party_aliases (party_id, name) VALUES
            ('p1', 'Acme West'), ('p1', 'Acme East'), ('p1', 'Acme Corp')`,
    });
    importNames(db, ['Acme LLC', 'Acme West', 'Acme East', 'Acme Corp']);

    const response = handleSplitParty(db, {
      type: 'splitParty',
      id: 1,
      input: {
        partyId: 'p1',
        newName: 'Acme West Co',
        aliases: ['ACME WEST', 'Acme East'],
      },
    });
    if (response.type !== 'partySplit') throw new Error('Unexpected response');

    expect(response.party.name).toBe('Acme West Co');
    expect(response.party.aliases).toEqual(['Acme East', 'Acme West']);
    const source = getParties(db).find((p) => p.id === 'p1');
    expect(source?.name).toBe('Acme LLC');
    expect(source?.aliases).toEqual(['Acme Corp']);
    expect(transactionParties(db)).toEqual([
      { party_name: 'Acme Corp', current_name: 'Acme LLC' },
      { party_name: 'Acme East', current_name: 'Acme West Co' },
      { party_name: 'Acme LLC', current_name: 'Acme LLC' },
      { party_name: 'Acme West', current_name: 'Acme West Co' },
    ]);
  });

  it('uses a selected alias as the new display name when they match', async () => {
    const db = await openDatabase();
    db.exec({
      sql: `INSERT INTO parties (id, name) VALUES ('p1', 'Acme LLC')`,
    });
    db.exec({
      sql: `INSERT INTO party_aliases (party_id, name) VALUES ('p1', 'Acme West')`,
    });
    importNames(db, ['Acme LLC', 'Acme West']);

    const response = handleSplitParty(db, {
      type: 'splitParty',
      id: 1,
      input: {
        partyId: 'p1',
        newName: 'acme west',
        aliases: ['Acme West'],
      },
    });
    if (response.type !== 'partySplit') throw new Error('Unexpected response');
    expect(response.party.name).toBe('acme west');
    expect(response.party.aliases).toEqual([]);
    expect(transactionParties(db)).toEqual([
      { party_name: 'Acme LLC', current_name: 'Acme LLC' },
      { party_name: 'Acme West', current_name: 'acme west' },
    ]);
  });

  it('merges multiple parties into one kept party in one action', async () => {
    const db = await openDatabase();
    db.exec({
      sql: `INSERT INTO parties (id, name) VALUES ('p1', 'Acme LLC'), ('p2', 'Acme West'), ('p3', 'Acme East')`,
    });
    db.exec({
      sql: `INSERT INTO party_aliases (party_id, name) VALUES ('p2', 'Acme W'), ('p3', 'Acme E')`,
    });
    importNames(db, ['Acme LLC', 'Acme West', 'Acme W', 'Acme East', 'Acme E']);

    const response = handleMergeParties(db, {
      type: 'mergeParties',
      id: 1,
      keepId: 'p1',
      removeIds: ['p2', 'p3'],
    });
    expect(response.type).toBe('partiesMerged');
    expect(getParties(db)).toEqual([
      {
        id: 'p1',
        name: 'Acme LLC',
        aliases: ['Acme E', 'Acme East', 'Acme W', 'Acme West'],
        phone: null,
        email: null,
        addressLine1: null,
        addressLine2: null,
        city: null,
        state: null,
        zip: null,
        createdAt: expect.any(String),
      },
    ]);
    expect(
      transactionParties(db).every(
        (row) => (row as { current_name: string }).current_name === 'Acme LLC',
      ),
    ).toBe(true);
  });

  it('rejects invalid merge and split requests', async () => {
    const db = await openDatabase();
    db.exec({
      sql: `INSERT INTO parties (id, name) VALUES ('p1', 'Acme LLC'), ('p2', 'Other Co')`,
    });
    db.exec({
      sql: `INSERT INTO party_aliases (party_id, name) VALUES ('p1', 'Acme West')`,
    });

    expect(() =>
      handleMergeParties(db, {
        type: 'mergeParties',
        id: 1,
        keepId: 'p1',
        removeIds: ['p1'],
      }),
    ).toThrow(/other than the one you are keeping/);

    expect(() =>
      handleSplitParty(db, {
        type: 'splitParty',
        id: 2,
        input: {
          partyId: 'p1',
          newName: 'Acme West Co',
          aliases: [],
        },
      }),
    ).toThrow(/at least one alias/);

    expect(() =>
      handleSplitParty(db, {
        type: 'splitParty',
        id: 3,
        input: {
          partyId: 'p1',
          newName: 'Acme West Co',
          aliases: ['Other Co'],
        },
      }),
    ).toThrow(/not an alias of this party/);

    expect(() =>
      handleSplitParty(db, {
        type: 'splitParty',
        id: 4,
        input: {
          partyId: 'p1',
          newName: 'other co',
          aliases: ['Acme West'],
        },
      }),
    ).toThrow(/already exists/);

    expect(getParties(db).length).toBe(2);
  });
});
