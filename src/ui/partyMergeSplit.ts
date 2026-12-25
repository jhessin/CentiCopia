/**
 * Merge and split party forms. Inputs: state.allParties, form selections, and
 * confirmation prompts. Outputs: mergeParties/splitParty DB commands and
 * refreshed party/transaction views. Depends on shared actions and pure
 * confirmation text.
 */

import { nameKey } from '../core/names';
import type { Party } from '../db/types';
import * as dom from './dom';
import { partyNamesAreAvailable } from './partyNameCheck';
import { fillPartySelect, renderAliasOptions } from './partyMergeSplitOptions';
import {
  mergeConfirmation,
  splitConfirmation,
} from './partyMergeSplitMessages';
import { state } from './state';
import type { ViewDeps } from './types';

/** Wire the merge and split forms. Input: shared UI dependencies. */
export function setupPartyMergeSplit(deps: ViewDeps): void {
  let selectedAliasKeys: Set<string> = new Set();

  /** Look up a selected party by id. */
  function partyById(id: string): Party | undefined {
    return state.allParties.find((party: Party): boolean => party.id === id);
  }

  /** Sync button disabled flags with busy state and current selections. */
  function updateButtons(): void {
    const keep: string = dom.mergeKeepPartySelect.value;
    const remove: string = dom.mergeRemovePartySelect.value;
    dom.mergePartiesButton.disabled =
      state.busy ||
      state.allParties.length < 2 ||
      keep === remove ||
      keep === '';

    const source: Party | undefined = partyById(
      dom.splitSourcePartySelect.value,
    );
    dom.splitNewNameInput.disabled = state.busy || source === undefined;
    dom.splitPartyButton.disabled =
      state.busy ||
      source === undefined ||
      selectedAliasKeys.size === 0 ||
      dom.splitNewNameInput.value.trim().length === 0;
  }

  /** Refresh every select and checkbox list after data changes. */
  function renderAll(): void {
    fillPartySelect(dom.mergeKeepPartySelect, state.allParties);
    fillPartySelect(dom.mergeRemovePartySelect, state.allParties);
    fillPartySelect(dom.splitSourcePartySelect, state.allParties);
    // Merge needs two distinct parties by default.
    if (
      dom.mergeKeepPartySelect.value === dom.mergeRemovePartySelect.value &&
      state.allParties.length > 1
    ) {
      const other: Party | undefined = state.allParties.find(
        (party: Party): boolean => party.id !== dom.mergeKeepPartySelect.value,
      );
      if (other !== undefined) dom.mergeRemovePartySelect.value = other.id;
    }
    const source: Party | undefined = partyById(
      dom.splitSourcePartySelect.value,
    );
    // Drop alias selections that no longer belong to the source party after a
    // refresh so the split button cannot submit stale choices.
    selectedAliasKeys = new Set(
      [...selectedAliasKeys].filter((key: string): boolean =>
        (source?.aliases ?? []).some(
          (alias: string): boolean => nameKey(alias) === key,
        ),
      ),
    );
    renderAliasOptions(
      source,
      selectedAliasKeys,
      dom.splitAliasOptions,
      dom.splitAliasHint,
    );
    updateButtons();
  }

  dom.mergeKeepPartySelect.addEventListener('change', updateButtons);
  dom.mergeRemovePartySelect.addEventListener('change', updateButtons);
  dom.splitSourcePartySelect.addEventListener('change', (): void => {
    selectedAliasKeys = new Set();
    renderAll();
  });
  dom.splitAliasOptions.addEventListener('change', (): void => {
    const boxes: NodeListOf<HTMLInputElement> =
      dom.splitAliasOptions.querySelectorAll<HTMLInputElement>(
        'input[type="checkbox"]:checked',
      );
    selectedAliasKeys = new Set(
      Array.from(boxes, (box: HTMLInputElement): string =>
        nameKey(box.dataset.alias ?? ''),
      ),
    );
    updateButtons();
  });
  dom.splitNewNameInput.addEventListener('input', updateButtons);

  dom.mergePartiesForm.addEventListener(
    'submit',
    (event: SubmitEvent): void => {
      event.preventDefault();
      const keep: Party | undefined = partyById(dom.mergeKeepPartySelect.value);
      const remove: Party | undefined = partyById(
        dom.mergeRemovePartySelect.value,
      );
      if (keep === undefined || remove === undefined || keep.id === remove.id)
        return;
      if (!window.confirm(mergeConfirmation(keep.name, remove.name))) {
        deps.actions.setStatus('Party merge cancelled.');
        return;
      }

      void deps.actions.runAction(async (): Promise<void> => {
        await deps.database.mergeParties(keep.id, remove.id);
        await deps.views.refreshParties();
        await deps.views.refreshTransactions();
      }, 'Parties merged.');
    },
  );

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
      selectedAliasKeys = new Set();
      dom.splitNewNameInput.value = '';
      await deps.views.refreshParties();
      await deps.views.refreshTransactions();
    }, 'Party split created.');
  });

  // Re-render after every busy transition, including the initial data load and
  // each merge/split action, so the selects and checkboxes match the database.
  deps.actions.onBusyChange((busy: boolean): void => {
    if (!busy) renderAll();
    updateButtons();
  });
  renderAll();
}
