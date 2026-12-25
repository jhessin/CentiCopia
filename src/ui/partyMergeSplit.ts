/**
 * Merge and split party form wiring. Inputs: state.allParties, checkbox and
 * search input events, and shared selection sets. Outputs: refreshed selects,
 * checkbox lists, hints, and button states. Depends on submit handlers and
 * pure rendering helpers.
 */

import { nameKey } from '../core/names';
import type { Party } from '../db/types';
import * as dom from './dom';
import {
  fillPartySelect,
  renderAliasOptions,
  renderMergeOptions,
} from './partyMergeSplitOptions';
import { selectedAliasKeys, selectedRemoveIds } from './partyMergeSplitState';
import { setupMergeSubmit, setupSplitSubmit } from './partyMergeSplitSubmit';
import { state } from './state';
import type { ViewDeps } from './types';

/** Replace the contents of a selection set without changing its identity. */
function replaceSet(target: Set<string>, values: Iterable<string>): void {
  target.clear();
  for (const value of values) target.add(value);
}

/** Wire the merge and split forms. Input: shared UI dependencies. */
export function setupPartyMergeSplit(deps: ViewDeps): {
  queuePartyForMerge: (partyId: string) => void;
} {
  /** Look up a selected party by id. */
  function partyById(id: string): Party | undefined {
    return state.allParties.find((party: Party): boolean => party.id === id);
  }

  /** Read checked party ids from the merge checkbox list. */
  function readMergeSelections(): Set<string> {
    const boxes: NodeListOf<HTMLInputElement> =
      dom.mergeRemoveOptions.querySelectorAll<HTMLInputElement>(
        'input[type="checkbox"]:checked',
      );
    return new Set(
      Array.from(
        boxes,
        (box: HTMLInputElement): string => box.dataset.partyId ?? '',
      ),
    );
  }

  /**
   * Merge visible checked boxes with selections hidden by the search filter.
   * Inputs: current DOM checkboxes and selectedRemoveIds. Output: none.
   * Side effects: updates selectedRemoveIds so filtering never drops a check.
   */
  function syncMergeSelections(): void {
    const visibleIds: Set<string> = new Set(
      Array.from(
        dom.mergeRemoveOptions.querySelectorAll<HTMLInputElement>(
          'input[type="checkbox"]',
        ),
        (box: HTMLInputElement): string => box.dataset.partyId ?? '',
      ),
    );
    const checkedVisible: Set<string> = readMergeSelections();
    const keptHidden: string[] = [...selectedRemoveIds].filter(
      (id: string): boolean => !visibleIds.has(id),
    );
    replaceSet(selectedRemoveIds, [...keptHidden, ...checkedVisible]);
  }

  /** Sync button disabled flags with busy state and current selections. */
  function updateButtons(): void {
    const keep: string = dom.mergeKeepPartySelect.value;
    dom.mergePartiesButton.disabled =
      state.busy ||
      state.allParties.length < 2 ||
      keep === '' ||
      selectedRemoveIds.size === 0;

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
    fillPartySelect(dom.splitSourcePartySelect, state.allParties);

    // A selected keep party cannot also be merged away.
    replaceSet(
      selectedRemoveIds,
      [...selectedRemoveIds].filter((id: string): boolean =>
        state.allParties.some(
          (party: Party): boolean =>
            party.id === id && party.id !== dom.mergeKeepPartySelect.value,
        ),
      ),
    );
    renderMergeOptions(
      state.allParties,
      dom.mergeKeepPartySelect.value,
      selectedRemoveIds,
      dom.mergeRemoveFilterInput.value,
      dom.mergeRemoveOptions,
      dom.mergeRemoveHint,
    );
    const source: Party | undefined = partyById(
      dom.splitSourcePartySelect.value,
    );
    // Drop alias selections that no longer belong to the source party after a
    // refresh so the split button cannot submit stale choices.
    replaceSet(
      selectedAliasKeys,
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

  dom.mergeKeepPartySelect.addEventListener('change', (): void => {
    renderAll();
  });
  dom.mergeRemoveOptions.addEventListener('change', (): void => {
    syncMergeSelections();
    renderAll();
  });
  dom.mergeRemoveFilterInput.addEventListener('input', renderAll);
  dom.splitSourcePartySelect.addEventListener('change', (): void => {
    selectedAliasKeys.clear();
    renderAll();
  });
  dom.splitAliasOptions.addEventListener('change', (): void => {
    const boxes: NodeListOf<HTMLInputElement> =
      dom.splitAliasOptions.querySelectorAll<HTMLInputElement>(
        'input[type="checkbox"]:checked',
      );
    replaceSet(
      selectedAliasKeys,
      Array.from(boxes, (box: HTMLInputElement): string =>
        nameKey(box.dataset.alias ?? ''),
      ),
    );
    updateButtons();
  });
  dom.splitNewNameInput.addEventListener('input', updateButtons);

  /** Set the keep party from a list-row action and show the merge panel. */
  function queuePartyForMerge(partyId: string): void {
    dom.mergeKeepPartySelect.value = partyId;
    selectedRemoveIds.delete(partyId);
    renderAll();
    dom.mergePartiesForm.scrollIntoView({
      block: 'nearest',
      behavior: 'smooth',
    });
    const party: Party | undefined = partyById(partyId);
    deps.actions.setStatus(
      party === undefined
        ? 'Select parties to merge into the kept party.'
        : `Keeping "${party.name}". Check the parties to merge into it.`,
    );
  }

  setupMergeSubmit(deps);
  setupSplitSubmit(deps);

  // Re-render after every busy transition, including the initial data load and
  // each merge/split action, so the selects and checkboxes match the database.
  deps.actions.onBusyChange((busy: boolean): void => {
    if (!busy) renderAll();
    updateButtons();
  });
  renderAll();
  return { queuePartyForMerge };
}
