/**
 * Atomic merge and split operations for parties. Inputs: worker requests plus
 * an open SQLite database. Outputs: DatabaseResponse messages. Side effects:
 * reassigns aliases and transactions, and inserts/deletes party rows in one
 * database transaction.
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

/** Read one party's display name, throwing if the id is unknown. */
function partyName(db: Database, partyId: string): string {
  const name: unknown = db.selectValue(
    'SELECT name FROM parties WHERE id = ?',
    [partyId],
  );
  if (typeof name !== 'string') throw new Error('Party not found.');
  return name;
}

/** Build a Party domain object including its current aliases. */
function readParty(db: Database, partyId: string): Party {
  const row: unknown = db.selectObject(
    `SELECT id, name, phone, email, address_line1, address_line2, city, state,
            zip, created_at
     FROM parties WHERE id = ?`,
    [partyId],
  );
  if (!isPartyRow(row)) throw new Error('Party not found.');
  return {
    ...mapParty(row),
    aliases: getAliasesByParty(db).get(partyId) ?? [],
  };
}

/**
 * Fold one or more parties into another, keeping the kept party's display name.
 * Inputs: keepId and removeIds. Output: part of a DatabaseResponse. Side
 * effects: moves removed parties' aliases and transactions to the kept party,
 * then deletes the removed parties. Each removed display name becomes an alias
 * so its old CSV labels keep resolving to the kept party.
 */
export function handleMergeParties(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'mergeParties' }>,
): DatabaseResponse {
  const { keepId, removeIds } = request;
  const uniqueRemoveIds: string[] = [...new Set(removeIds)];
  if (uniqueRemoveIds.length === 0) {
    throw new Error('Choose at least one party to merge.');
  }
  if (uniqueRemoveIds.includes(keepId)) {
    throw new Error('Choose parties other than the one you are keeping.');
  }

  db.transaction((): void => {
    partyName(db, keepId); // ensures the kept party exists
    for (const removeId of uniqueRemoveIds) {
      const removedName: string = partyName(db, removeId);

      // Alias names are globally unique, so these reassignments cannot collide
      // with the kept party's existing names or aliases.
      db.exec({
        sql: 'UPDATE party_aliases SET party_id = ? WHERE party_id = ?',
        bind: [keepId, removeId],
      });
      db.exec({
        sql: 'UPDATE transactions SET party_id = ? WHERE party_id = ?',
        bind: [keepId, removeId],
      });
      db.exec({ sql: 'DELETE FROM parties WHERE id = ?', bind: [removeId] });

      // Keep the removed display name as an alias of the kept party.
      replaceAliases(db, keepId, getAliasesByParty(db).get(keepId) ?? [], [
        removedName,
      ]);
    }
  });

  return { id: request.id, type: 'partiesMerged' };
}

/**
 * Move selected aliases and their provenance-matched transactions into a new
 * party. Inputs: source party id, new display name, and selected aliases.
 * Output: partySplit response with the new Party. Side effects: inserts one
 * party, moves alias rows and matching transactions, deletes moved aliases.
 * Transactions with no stored provenance name stay with the original party.
 */
export function handleSplitParty(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'splitParty' }>,
): DatabaseResponse {
  const { partyId, newName, aliases } = request.input;
  const name: string = normalizeName('Party', newName);
  // A name already used as one of this party's aliases is fine when that alias
  // is being split off; it becomes the new party's display name below.
  assertPartyNameAvailable(db, name, partyId);

  const sourceAliases: string[] = getAliasesByParty(db).get(partyId) ?? [];
  const available: Map<string, string> = new Map(
    sourceAliases.map((alias: string): [string, string] => [
      nameKey(alias),
      alias,
    ]),
  );
  if (
    available.has(nameKey(name)) &&
    !aliases.some(
      (candidate: string): boolean => nameKey(candidate) === nameKey(name),
    )
  ) {
    throw new Error(`The name "${name}" stays an alias of the original party.`);
  }
  const selected: string[] = [];
  for (const candidate of aliases) {
    const key: string = nameKey(normalizeName('Alias', candidate));
    const found: string | undefined = available.get(key);
    if (found === undefined) {
      throw new Error(`"${candidate}" is not an alias of this party.`);
    }
    if (!selected.some((alias: string): boolean => nameKey(alias) === key)) {
      selected.push(found);
    }
  }
  if (selected.length === 0) {
    throw new Error('Choose at least one alias to split off.');
  }

  let newPartyId: string = '';
  db.transaction((): void => {
    partyName(db, partyId);
    newPartyId = crypto.randomUUID();
    db.exec({
      sql: 'INSERT INTO parties (id, name) VALUES (?, ?)',
      bind: [newPartyId, name],
    });

    for (const alias of selected) {
      // Transactions record the matched name/alias at import/entry time, so
      // only those tied to the selected aliases follow the split.
      db.exec({
        sql: `UPDATE transactions SET party_id = ?
              WHERE party_id = ? AND lower(trim(party_name)) = lower(trim(?))`,
        bind: [newPartyId, partyId, alias],
      });
      db.exec({
        sql: 'DELETE FROM party_aliases WHERE party_id = ? AND lower(trim(name)) = lower(trim(?))',
        bind: [partyId, alias],
      });
      // If the new display name is itself one of the split aliases, it is
      // already the new party's name and should not also be an alias.
      if (nameKey(alias) !== nameKey(name)) {
        db.exec({
          sql: 'INSERT INTO party_aliases (party_id, name) VALUES (?, ?)',
          bind: [newPartyId, alias],
        });
      }
    }
  });

  return {
    id: request.id,
    type: 'partySplit',
    party: readParty(db, newPartyId),
  };
}
