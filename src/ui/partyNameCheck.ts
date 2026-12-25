/**
 * Duplicate-name checks for party display names and aliases. Inputs: candidate
 * names, state.allParties, and shared actions. Output: boolean. Side effects:
 * status line and a confirmation prompt for near matches.
 */

import { findExactName, findNearName } from '../core/names';
import type { Party } from '../db/types';
import type { UiActions } from './types';

/**
 * Check exact and near-duplicate names against display names and aliases.
 * Inputs: candidate display name, aliases, parties to check against, shared
 * actions, and an optional party id to exclude. Output: true when available.
 */
export function partyNamesAreAvailable(
  name: string,
  aliases: readonly string[],
  parties: readonly Party[],
  actions: UiActions,
  exceptId?: string,
): boolean {
  const existingNames: string[] = parties
    .filter((party: Party): boolean => party.id !== exceptId)
    .flatMap((party: Party): string[] => [party.name, ...party.aliases]);

  for (const candidate of [name, ...aliases]) {
    const exact: string | undefined = findExactName(existingNames, candidate);
    if (exact !== undefined) {
      actions.setStatus(
        `"${candidate}" is already used by a party or alias.`,
        'error',
      );
      return false;
    }
    const near: string | undefined = findNearName(existingNames, candidate);
    if (near !== undefined) {
      const message: string = `"${near}" already exists. Use "${candidate}" anyway?`;
      if (!window.confirm(message)) {
        actions.setStatus('Party changes cancelled.');
        return false;
      }
    }
  }
  return true;
}
