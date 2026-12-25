/**
 * Party handlers for the worker. Inputs: party request payloads.
 * Output: DatabaseResponse messages. Side effects: CRUD on parties and their
 * aliases; keeps display names and aliases globally unique.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';
import { nameKey, normalizeName } from '../../core/names';
import type { DatabaseRequest, DatabaseResponse } from '../protocol';
import type { Party } from '../types';
import { mapParty, isPartyRow } from '../party.mapper';
import {
  assertPartyNameAvailable,
  getAliasesByParty,
  replaceAliases,
} from '../partyAliases';

export function handleGetParties(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'getParties' }>,
): DatabaseResponse {
  const rows: unknown[] = db.selectObjects(`
    SELECT id, name, phone, email,
           address_line1, address_line2, city, state, zip, created_at
    FROM parties
    ORDER BY name
  `);
  const aliases: Map<string, string[]> = getAliasesByParty(db);

  const parties: Party[] = rows.map((row: unknown): Party => {
    if (!isPartyRow(row)) throw new Error('Unexpected party row shape.');
    return { ...mapParty(row), aliases: aliases.get(row.id) ?? [] };
  });

  return { id: request.id, type: 'parties', parties };
}

export function handleCreateParty(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'createParty' }>,
): DatabaseResponse {
  const name: string = normalizeName('Party', request.input.name);
  assertPartyNameAvailable(db, name);

  const phone: string | null = request.input.phone?.trim() || null;
  const email: string | null = request.input.email?.trim() || null;
  const addressLine1: string | null =
    request.input.addressLine1?.trim() || null;
  const addressLine2: string | null =
    request.input.addressLine2?.trim() || null;
  const city: string | null = request.input.city?.trim() || null;
  const state: string | null = request.input.state?.trim() || null;
  const zip: string | null = request.input.zip?.trim() || null;

  const row: unknown = db.selectObject(
    'INSERT INTO parties (id, name, phone, email, address_line1, address_line2, city, state, zip) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id, name, phone, email, address_line1, address_line2, city, state, zip, created_at',
    [
      crypto.randomUUID(),
      name,
      phone,
      email,
      addressLine1,
      addressLine2,
      city,
      state,
      zip,
    ],
  );
  if (!isPartyRow(row)) throw new Error('Party creation failed.');

  return {
    id: request.id,
    type: 'partyCreated',
    party: { ...mapParty(row), aliases: [] },
  };
}

export function handleUpdateParty(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'updateParty' }>,
): DatabaseResponse {
  const name: string = normalizeName('Party', request.input.name);
  const phone: string | null = request.input.phone?.trim() || null;
  const email: string | null = request.input.email?.trim() || null;
  const addressLine1: string | null =
    request.input.addressLine1?.trim() || null;
  const addressLine2: string | null =
    request.input.addressLine2?.trim() || null;
  const city: string | null = request.input.city?.trim() || null;
  const state: string | null = request.input.state?.trim() || null;
  const zip: string | null = request.input.zip?.trim() || null;

  let party: Party | undefined;
  db.transaction((): void => {
    assertPartyNameAvailable(db, name, request.partyId);
    const current: unknown = db.selectValue(
      'SELECT name FROM parties WHERE id = ?',
      [request.partyId],
    );
    if (typeof current !== 'string') throw new Error('Party not found.');

    // Renaming keeps the old display name as an alias so older CSV labels
    // continue to resolve to this same party.
    const oldName: string[] =
      nameKey(current) !== nameKey(name) ? [current] : [];
    const existingAliases: string[] =
      getAliasesByParty(db).get(request.partyId) ?? [];
    const desiredAliases: readonly string[] =
      request.input.aliases ?? existingAliases;

    const row: unknown = db.selectObject(
      'UPDATE parties SET name = ?, phone = ?, email = ?, address_line1 = ?, address_line2 = ?, city = ?, state = ?, zip = ? WHERE id = ? RETURNING id, name, phone, email, address_line1, address_line2, city, state, zip, created_at',
      [
        name,
        phone,
        email,
        addressLine1,
        addressLine2,
        city,
        state,
        zip,
        request.partyId,
      ],
    );
    if (!isPartyRow(row)) throw new Error('Party not found.');

    replaceAliases(db, request.partyId, desiredAliases, oldName);
    party = { ...mapParty(row), aliases: [] };
  });

  if (party === undefined) throw new Error('Party not found.');
  const aliases: Map<string, string[]> = getAliasesByParty(db);
  return {
    id: request.id,
    type: 'partyUpdated',
    party: { ...party, aliases: aliases.get(request.partyId) ?? [] },
  };
}

export function handleRemoveParty(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'removeParty' }>,
): DatabaseResponse {
  const used: unknown = db.selectValue(
    'SELECT 1 FROM transactions WHERE party_id = ? LIMIT 1',
    [request.partyId],
  );
  if (used !== undefined) {
    throw new Error(
      'This party is used by a transaction and cannot be removed.',
    );
  }

  // Foreign-key cascade is not enabled on the OPFS connection, so remove
  // aliases explicitly before the party row.
  db.transaction((): void => {
    db.exec({
      sql: 'DELETE FROM party_aliases WHERE party_id = ?',
      bind: [request.partyId],
    });
    db.exec({
      sql: 'DELETE FROM parties WHERE id = ?',
      bind: [request.partyId],
    });
  });
  return { id: request.id, type: 'partyRemoved' };
}
