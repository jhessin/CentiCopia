import type { Party } from './types';
export interface PartyRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  created_at: string;
}

/** Map one SQL party row to a Party; aliases are supplied by the caller. */
export function mapParty(row: PartyRow, aliases: string[] = []): Party {
  return {
    id: row.id,
    name: row.name,
    aliases,
    phone: row.phone,
    email: row.email,
    addressLine1: row.address_line1,
    addressLine2: row.address_line2,
    city: row.city,
    state: row.state,
    zip: row.zip,
    createdAt: row.created_at,
  };
}

export function isPartyRow(value: unknown): value is PartyRow {
  if (typeof value !== 'object' || value === null) return false;

  const row = value as Record<string, unknown>;

  return (
    typeof row.id === 'string' &&
    typeof row.name === 'string' &&
    (row.phone === null || typeof row.phone === 'string') &&
    (row.email === null || typeof row.email === 'string') &&
    (row.address_line1 === null || typeof row.address_line1 === 'string') &&
    (row.address_line2 === null || typeof row.address_line2 === 'string') &&
    (row.city === null || typeof row.city === 'string') &&
    (row.state === null || typeof row.state === 'string') &&
    (row.zip === null || typeof row.zip === 'string') &&
    typeof row.created_at === 'string'
  );
}
