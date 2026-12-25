/**
 * Rendering helpers for the merge/split party selects and alias checkboxes.
 * Inputs: party lists and selected alias keys. Outputs: select options,
 * checkbox DOM, and plain-language hint text. No DB access.
 */

import { html, render } from 'lit-html';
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
