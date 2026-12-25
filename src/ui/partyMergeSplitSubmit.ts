/**
 * Submit handlers for the merge-parties and split-party forms. Inputs: form
 * selections, confirmation prompts, and shared party data. Outputs:
 * mergeParties/splitParty DB commands and refreshed views. No rendering.
 */

import { nameKey } from '../core/names';
import type { Party } from '../db/types';
import * as dom from './dom';
import {
  mergeConfirmation,
  splitConfirmation,
} from './partyMergeSplitMessages';
import { partyNamesAreAvailable } from './partyNameCheck';
import { selectedAliasKeys, selectedRemoveIds } from './partyMergeSplitState';
import { state } from './state';
import type { ViewDeps } from './types';

/** Look up a party in the shared state by id. */
function partyById(id: string): Party | undefined {
  return state.allParties.find((party: Party): boolean => party.id === id);
}

/**
 * Wire the merge form submit. Inputs: shared UI dependencies. Output: none.
 * Side effects: asks for confirmation, runs the merge DB command, and clears
 * the checked parties on success.
 */
export function setupMergeSubmit(deps: ViewDeps): void {
  dom.mergePartiesForm.addEventListener(
    'submit',
    (event: SubmitEvent): void => {
      event.preventDefault();
      const keep: Party | undefined = partyById(dom.mergeKeepPartySelect.value);
      const removeIds: string[] = [...selectedRemoveIds].filter(
        (id: string): boolean => id !== keep?.id,
      );
      const removeParties: Party[] = removeIds
        .map((id: string): Party | undefined => partyById(id))
        .filter(
          (party: Party | undefined): party is Party => party !== undefined,
        );
      if (keep === undefined || removeParties.length === 0) return;
      const removeNames: string[] = removeParties.map(
        (p: Party): string => p.name,
      );
      if (!window.confirm(mergeConfirmation(keep.name, removeNames))) {
        deps.actions.setStatus('Party merge cancelled.');
        return;
      }

      void deps.actions.runAction(async (): Promise<void> => {
        await deps.database.mergeParties(keep.id, removeIds);
        selectedRemoveIds.clear();
        await deps.views.refreshParties();
        await deps.views.refreshTransactions();
      }, 'Parties merged.');
    },
  );
}

/**
 * Wire the split form submit. Inputs: shared UI dependencies. Output: none.
 * Side effects: checks new-name availability, asks for confirmation, runs the
 * split DB command, and clears the form on success.
 */
export function setupSplitSubmit(deps: ViewDeps): void {
  dom.splitPartyForm.addEventListener('submit', (event: SubmitEvent): void => {
    event.preventDefault();
    const source: Party | undefined = partyById(
      dom.splitSourcePartySelect.value,
    );
    const newName: string = dom.splitNewNameInput.value.trim();
    if (source === undefined || selectedAliasKeys.size === 0) return;
    if (
      !partyNamesAreAvailable(
        newName,
        [],
        state.allParties,
        deps.actions,
        source.id,
      )
    ) {
      return;
    }
    const aliases: string[] = source.aliases.filter((alias: string): boolean =>
      selectedAliasKeys.has(nameKey(alias)),
    );
    if (!window.confirm(splitConfirmation(newName, aliases))) {
      deps.actions.setStatus('Party split cancelled.');
      return;
    }

    void deps.actions.runAction(async (): Promise<void> => {
      await deps.database.splitParty({
        partyId: source.id,
        newName,
        aliases,
      });
      selectedAliasKeys.clear();
      dom.splitNewNameInput.value = '';
      await deps.views.refreshParties();
      await deps.views.refreshTransactions();
    }, 'Party split created.');
  });
}
