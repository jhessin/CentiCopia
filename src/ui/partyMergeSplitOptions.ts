/**
 * Rendering helpers for the merge/split party selects and alias checkboxes.
 * Inputs: party lists and selected alias keys. Outputs: select options,
 * checkbox DOM, and plain-language hint text. No DB access.
 */

import { html, nothing, render } from 'lit-html';
import { fuzzyMatch } from '../core/fuzzy';
import { nameKey } from '../core/names';
import type { Party } from '../db/types';

/**
 * Populate one party select, preserving the current choice when possible.
 * Inputs: target select and all parties. Output: none. Side effects: DOM.
 */
export function fillPartySelect(
  select: HTMLSelectElement,
  parties: readonly Party[],
): void {
  const previous: string = select.value;
  render(
    html`${parties.map(
      (party: Party) => html`<option value=${party.id}>${party.name}</option>`,
    )}`,
    select,
  );
  const stillThere: boolean = parties.some(
    (party: Party): boolean => party.id === previous,
  );
  select.value = stillThere ? previous : (parties[0]?.id ?? '');
}

/**
 * Draw checkboxes for parties that can be merged into the kept party.
 * Inputs: all parties, selected keep id, selected remove ids, filter text, and
 * DOM targets. Output: none. Side effects: DOM. The keep party is shown
 * disabled so it cannot be merged into itself.
 */
export function renderMergeOptions(
  parties: readonly Party[],
  keepId: string,
  selectedRemoveIds: ReadonlySet<string>,
  filter: string,
  container: HTMLDivElement,
  hint: HTMLParagraphElement,
): void {
  if (parties.length < 2) {
    render(html``, container);
    hint.textContent = 'Add at least two parties to merge them.';
    return;
  }

  const visible: Party[] = parties.filter((party: Party): boolean =>
    fuzzyMatch(filter, party.name),
  );
  const hiddenSelected: number = [...selectedRemoveIds].filter(
    (id: string): boolean =>
      !visible.some((party: Party): boolean => party.id === id),
  ).length;

  const noMatches: boolean = filter.trim().length > 0 && visible.length === 0;
  if (selectedRemoveIds.size === 0) {
    hint.textContent = noMatches
      ? 'No parties match this search.'
      : 'Use the Merge button on a party in the list, or check parties here.';
  } else {
    const selectedText: string = `${selectedRemoveIds.size} ${
      selectedRemoveIds.size === 1 ? 'party' : 'parties'
    } selected to merge into the kept party.`;
    const hiddenText: string = noMatches
      ? 'No parties match this search.'
      : hiddenSelected > 0
        ? `${hiddenSelected} selected ${
            hiddenSelected === 1 ? 'party is' : 'parties are'
          } hidden by the search.`
        : '';
    hint.textContent = `${selectedText} ${hiddenText}`.trim();
  }

  render(
    html`${visible.map((party: Party) => {
      const isKeep: boolean = party.id === keepId;
      return html`<label class="checkbox-label">
        <input
          type="checkbox"
          data-party-id=${party.id}
          .checked=${selectedRemoveIds.has(party.id)}
          .disabled=${isKeep}
        />
        <span
          >${party.name}${
            isKeep ? html` <small>(kept party)</small>` : nothing
          }</span
        >
      </label>`;
    })}`,
    container,
  );
}

/**
 * Draw checkboxes for one party's aliases and update the hint text.
 * Inputs: source party, selected alias keys, checkbox container, and hint.
 * Output: none. Side effects: DOM.
 */
export function renderAliasOptions(
  source: Party | undefined,
  selectedAliasKeys: ReadonlySet<string>,
  container: HTMLDivElement,
  hint: HTMLParagraphElement,
): void {
  if (source === undefined) {
    render(html``, container);
    hint.textContent = 'Add aliases to a party to split them.';
    return;
  }

  hint.textContent =
    source.aliases.length === 0
      ? `"${source.name}" has no aliases to split off.`
      : 'Choose the aliases to move into the new party:';

  render(
    html`${source.aliases.map(
      (alias: string) =>
        html`<label class="checkbox-label">
          <input
            type="checkbox"
            data-alias=${alias}
            .checked=${selectedAliasKeys.has(nameKey(alias))}
          />
          <span>${alias}</span>
        </label>`,
    )}`,
    container,
  );
}
