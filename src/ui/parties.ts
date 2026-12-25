/**
 * Party list, editor, add/edit/remove, and name-availability checks. Inputs:
 * state.allParties and form fields. Outputs: DB writes and refreshed party
 * list plus transaction party select. Depends on shared name matching.
 */

import { html, render } from 'lit-html';
import type { Party } from '../db/types';
import * as dom from './dom';
import { setupPartyAliasEditor } from './partyAliasEditor';
import { partyNamesAreAvailable } from './partyNameCheck';
import { state } from './state';
import type { ViewDeps, ViewHandles } from './types';

/** The party part of the shared view handle object. */
export type PartiesView = Pick<
  ViewHandles,
  'renderParties' | 'refreshParties' | 'closePartyEditor'
>;

/**
 * Wire party list and editor listeners.
 * Input: shared UI dependencies and optional merge-panel callback.
 * Output: render/refresh/close handles.
 */
export function setupParties(
  deps: ViewDeps,
  onMergeParty?: (partyId: string) => void,
): PartiesView {
  const aliasEditor = setupPartyAliasEditor(deps);

  /**
   * Populate the editor from a party and reveal it.
   * Input: party to edit. Output: none. Side effect: editor DOM.
   */
  function openPartyEditor(party: Party): void {
    state.editingPartyId = party.id;
    aliasEditor.setAliases(party.aliases);
    dom.partyEditorName.textContent = `Editing ${party.name}`;
    dom.editPartyNameInput.value = party.name;
    dom.editPartyPhoneInput.value = party.phone ?? '';
    dom.editPartyEmailInput.value = party.email ?? '';
    dom.editPartyAddressLine1Input.value = party.addressLine1 ?? '';
    dom.editPartyAddressLine2Input.value = party.addressLine2 ?? '';
    dom.editPartyCityInput.value = party.city ?? '';
    dom.editPartyStateInput.value = party.state ?? '';
    dom.editPartyZipInput.value = party.zip ?? '';
    dom.partyEditorPanel.hidden = false;
  }

  /**
   * Clear the editing flag and hide/reset the editor.
   * Inputs: none. Output: none. Side effects: editor DOM and state id.
   */
  function closePartyEditor(): void {
    state.editingPartyId = null;
    aliasEditor.clear();
    dom.partyEditorPanel.hidden = true;
    dom.partyEditForm.reset();
  }

  /**
   * Remove a party, then refresh the list.
   * Input: party to remove. Output: none; runs through runAction.
   */
  function removeParty(party: Party): void {
    void deps.actions.runAction(async (): Promise<void> => {
      await deps.database.removeParty(party.id);
      if (state.editingPartyId === party.id) closePartyEditor();
      await deps.views.refreshParties();
    }, 'Party removed.');
  }

  /**
   * Render the party list with Edit and Remove actions.
   * Input: parties to show (defaults to state.allParties). Output: DOM.
   */
  function renderParties(parties: Party[] = state.allParties): void {
    dom.partyCount.textContent = `${parties.length} parties`;

    if (parties.length === 0) {
      render(
        html`<li class="empty-state">
          No parties yet. Add one to get started.
        </li>`,
        dom.partyList,
      );
      return;
    }

    // lit-html escapes names and wires callbacks, replacing the old buttons
    // built with createElement + addEventListener.
    render(
      html`${parties.map(
        (party: Party) =>
          html`<li class="account-item">
            <span class="account-details">${party.name}</span>
            <div class="account-actions">
              <button
                type="button"
                class="secondary-button"
                @click=${(): void => openPartyEditor(party)}
              >
                Edit
              </button>
              <button
                type="button"
                class="secondary-button"
                ?disabled=${onMergeParty === undefined}
                @click=${(): void => onMergeParty?.(party.id)}
              >
                Merge
              </button>
              <button
                type="button"
                class="secondary-button"
                @click=${(): void => removeParty(party)}
              >
                Remove
              </button>
            </div>
          </li>`,
      )}`,
      dom.partyList,
    );
  }

  /**
   * Fetch parties and refresh the list and transaction party select.
   * Inputs: none. Output: resolves when both renders finish.
   */
  async function refreshParties(): Promise<void> {
    state.allParties = await deps.database.getParties();
    renderParties();
    deps.views.fillPartySelect();
  }

  dom.cancelPartyEditButton.addEventListener('click', (): void => {
    closePartyEditor();
  });

  dom.partyForm.addEventListener('submit', (event: SubmitEvent): void => {
    event.preventDefault();

    const name: string = dom.partyNameInput.value.trim();
    if (!partyNamesAreAvailable(name, [], state.allParties, deps.actions))
      return;

    void deps.actions.runAction(async (): Promise<void> => {
      await deps.database.createParty({ name });
      await deps.views.refreshParties();
      dom.partyForm.reset();
    }, 'Party created successfully.');
  });

  dom.partyEditForm.addEventListener('submit', (event: SubmitEvent): void => {
    event.preventDefault();
    const partyId: string | null = state.editingPartyId;
    if (partyId === null) return;

    const name: string = dom.editPartyNameInput.value.trim();
    const aliases: string[] = aliasEditor.getAliases();
    if (
      !partyNamesAreAvailable(
        name,
        aliases,
        state.allParties,
        deps.actions,
        partyId,
      )
    ) {
      return;
    }

    void deps.actions.runAction(async (): Promise<void> => {
      await deps.database.updateParty(partyId, {
        name,
        aliases,
        phone: dom.editPartyPhoneInput.value,
        email: dom.editPartyEmailInput.value,
        addressLine1: dom.editPartyAddressLine1Input.value,
        addressLine2: dom.editPartyAddressLine2Input.value,
        city: dom.editPartyCityInput.value,
        state: dom.editPartyStateInput.value,
        zip: dom.editPartyZipInput.value,
      });

      await deps.views.refreshParties();
      closePartyEditor();
    }, 'Party updated successfully.');
  });

  dom.refreshPartiesButton.addEventListener('click', (): void => {
    void deps.actions.runAction(
      refreshParties,
      'Parties refreshed successfully.',
    );
  });

  return { renderParties, refreshParties, closePartyEditor };
}
