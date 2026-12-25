/**
 * Party alias storage and name resolution for the worker. Inputs: an open
 * SQLite database and candidate names. Outputs: resolved party ids, alias
 * lists, and normalized alias arrays. Side effects: reads/writes party_aliases
 * inside the caller's transaction; enforces global name/alias uniqueness.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';
import { nameKey, normalizeName } from '../core/names';

/** A name resolved to an existing party, keeping the text that matched. */
export interface ResolvedParty {
  partyId: string;
  matchedName: string;
}

/**
 * Find one party by exact display name or alias (trimmed, case-insensitive).
 * Inputs: open DB and requested name. Output: ResolvedParty, or null when the
 * name is new. Side effects: none.
 */
export function resolveParty(
  db: Database,
  requested: string,
): ResolvedParty | null {
  const name: string = normalizeName('Party', requested);
  // Return the stored spelling so transaction provenance uses the canonical
  // display name or alias instead of whatever case the CSV happened to use.
  const byName: unknown = db.selectObject(
    'SELECT id, name FROM parties WHERE lower(trim(name)) = lower(trim(?))',
    [name],
  );
  if (isIdName(byName)) return { partyId: byName.id, matchedName: byName.name };

  const byAlias: unknown = db.selectObject(
    `SELECT p.id, a.name
     FROM party_aliases a
     JOIN parties p ON p.id = a.party_id
     WHERE lower(trim(a.name)) = lower(trim(?))`,
    [name],
  );
  if (isIdName(byAlias))
    return { partyId: byAlias.id, matchedName: byAlias.name };

  return null;
}

/** True when a selectObject result has the id and name columns we need. */
function isIdName(value: unknown): value is { id: string; name: string } {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string' && typeof row.name === 'string';
}

/** Read all aliases grouped by party id, sorted case-insensitively. */
export function getAliasesByParty(db: Database): Map<string, string[]> {
  const rows: unknown[] = db.selectObjects(
    'SELECT party_id, name FROM party_aliases ORDER BY lower(trim(name)), name',
  );
  const map: Map<string, string[]> = new Map();
  for (const item of rows) {
    const row = item as Record<string, unknown>;
    const partyId: string = String(row.party_id);
    const list: string[] = map.get(partyId) ?? [];
    list.push(String(row.name));
    map.set(partyId, list);
  }
  return map;
}

/**
 * Reject a display name that conflicts with another party's name or alias.
 * Inputs: open DB, candidate name, and optional party id being renamed.
 * Output: none; throws with a plain-language message on conflict.
 */
export function assertPartyNameAvailable(
  db: Database,
  requested: string,
  exceptPartyId?: string,
): void {
  const name: string = normalizeName('Party', requested);
  const sameName: unknown = db.selectValue(
    'SELECT id FROM parties WHERE lower(trim(name)) = lower(trim(?))',
    [name],
  );
  if (typeof sameName === 'string' && sameName !== exceptPartyId) {
    throw new Error(`A party named "${name}" already exists.`);
  }

  const aliasOwner: unknown = db.selectValue(
    `SELECT p.name
     FROM party_aliases a
     JOIN parties p ON p.id = a.party_id
     WHERE lower(trim(a.name)) = lower(trim(?)) AND a.party_id != ?`,
    [name, exceptPartyId ?? ''],
  );
  if (typeof aliasOwner === 'string') {
    throw new Error(
      `The name "${name}" is already an alias for "${aliasOwner}".`,
    );
  }
}

/**
 * Replace one party's aliases with a normalized, deduplicated list.
 * Inputs: open DB, party id, desired aliases, and extra names to include (for
 * example the previous display name after a rename). Output: none.
 * Side effects: deletes and re-inserts the party's alias rows. Caller wraps
 * this in a transaction. Throws on invalid or conflicting aliases.
 */
export function replaceAliases(
  db: Database,
  partyId: string,
  requestedAliases: readonly string[],
  extraNames: readonly string[] = [],
): void {
  const displayName: unknown = db.selectValue(
    'SELECT name FROM parties WHERE id = ?',
    [partyId],
  );
  if (typeof displayName !== 'string') throw new Error('Party not found.');

  const seen: Set<string> = new Set([nameKey(displayName)]);
  const aliases: string[] = [];
  for (const candidate of [...requestedAliases, ...extraNames]) {
    const alias: string = normalizeName('Alias', candidate);
    const key: string = nameKey(alias);
    if (seen.has(key)) continue;
    seen.add(key);
    aliases.push(alias);
  }

  for (const alias of aliases) {
    const conflict: unknown = db.selectValue(
      `SELECT p.name
       FROM parties p
       WHERE lower(trim(p.name)) = lower(trim(?)) AND p.id != ?`,
      [alias, partyId],
    );
    if (typeof conflict === 'string') {
      throw new Error(`An alias named "${alias}" is already used by a party.`);
    }
    const aliasConflict: unknown = db.selectValue(
      `SELECT a.party_id
       FROM party_aliases a
       WHERE lower(trim(a.name)) = lower(trim(?)) AND a.party_id != ?`,
      [alias, partyId],
    );
    if (aliasConflict !== undefined) {
      throw new Error(`An alias named "${alias}" is already used by a party.`);
    }
  }

  db.exec({
    sql: 'DELETE FROM party_aliases WHERE party_id = ?',
    bind: [partyId],
  });
  for (const alias of aliases) {
    db.exec({
      sql: 'INSERT INTO party_aliases (party_id, name) VALUES (?, ?)',
      bind: [partyId, alias],
    });
  }
}
