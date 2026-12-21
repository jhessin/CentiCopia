/**
 * Party handlers for the worker. Inputs: party request payloads.
 * Output: DatabaseResponse messages. Side effects: CRUD on parties table.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';
import { normalizeName } from '../../core/names';
import type { DatabaseRequest, DatabaseResponse } from '../protocol';
import type { Party } from '../types';
import { mapParty, isPartyRow } from '../party.mapper';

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

  const parties: Party[] = rows.map((row: unknown): Party => {
    if (!isPartyRow(row)) throw new Error('Unexpected party row shape.');
    return mapParty(row);
  });

  return { id: request.id, type: 'parties', parties };
}

export function handleCreateParty(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'createParty' }>,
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

  return { id: request.id, type: 'partyCreated', party: mapParty(row) };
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

  return { id: request.id, type: 'partyUpdated', party: mapParty(row) };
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

  db.exec({ sql: 'DELETE FROM parties WHERE id = ?', bind: [request.partyId] });
  return { id: request.id, type: 'partyRemoved' };
}
