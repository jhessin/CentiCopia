/**
 * Alias add/remove controls inside the Edit Party form. Inputs: typed alias
 * text, button clicks, and state.editingPartyAliases. Outputs: the alias list
 * returned when the party form is saved. Depends on core alias parsing,
 * lit-html, dom, state, and shared actions for status messages.
 */

import { html, render as renderHtml } from 'lit-html';
import { mergeAliasList, parseAliasInput } from '../core/partyAliases';
import * as dom from './dom';
import { state } from './state';
import type { ViewDeps } from './types';

/** Alias editor methods used by the party form. */
export interface PartyAliasEditorView {
  setAliases(aliases: readonly string[]): void;
  getAliases(): string[];
  clear(): void;
}

/**
 * Wire the alias input, Add button, and removable alias list.
 * Input: shared UI dependencies. Output: set/get/clear handles.
 */
export function setupPartyAliasEditor(deps: ViewDeps): PartyAliasEditorView {
  /** Enable Add only while there is text and the app is not busy. */
  function syncAddButton(): void {
    dom.addPartyAliasButton.disabled =
      state.busy || dom.editPartyAliasInput.value.trim().length === 0;
  }

  /** Draw each alias with a Remove button using lit-html escapes. */
  function renderList(): void {
    renderHtml(
      html`${state.editingPartyAliases.map(
        (alias: string, index: number) =>
          html`<li class="alias-item">
            <span>${alias}</span>
            <button
              type="button"
              class="secondary-button"
              @click=${(): void => removeAlias(index)}
            >
              Remove
            </button>
          </li>`,
      )}`,
      dom.editPartyAliasList,
    );
  }

  /** Remove one alias by position in the editing list. */
  function removeAlias(index: number): void {
    state.editingPartyAliases = state.editingPartyAliases.filter(
      (_alias: string, position: number): boolean => position !== index,
    );
    renderList();
  }

  /** Parse the input and append new, unique aliases. */
  function addFromInput(): void {
    try {
      const parsed: string[] = parseAliasInput(dom.editPartyAliasInput.value);
      if (parsed.length === 0) return;
      const merged: string[] = mergeAliasList(
        state.editingPartyAliases,
        parsed,
      );
      if (merged.length === state.editingPartyAliases.length) {
        deps.actions.setStatus('That alias is already in the list.');
        return;
      }
      state.editingPartyAliases = merged;
      dom.editPartyAliasInput.value = '';
      syncAddButton();
      renderList();
    } catch (error: unknown) {
      deps.actions.setStatus(
        error instanceof Error ? error.message : String(error),
        'error',
      );
    }
  }

  dom.editPartyAliasInput.addEventListener('input', syncAddButton);
  dom.editPartyAliasInput.addEventListener(
    'keydown',
    (event: KeyboardEvent): void => {
      if (event.key === 'Enter') {
        event.preventDefault();
        addFromInput();
      }
    },
  );
  dom.addPartyAliasButton.addEventListener('click', addFromInput);

  return {
    setAliases(aliases: readonly string[]): void {
      state.editingPartyAliases = [...aliases];
      dom.editPartyAliasInput.value = '';
      syncAddButton();
      renderList();
    },
    getAliases(): string[] {
      return [...state.editingPartyAliases];
    },
    clear(): void {
      state.editingPartyAliases = [];
      dom.editPartyAliasInput.value = '';
      syncAddButton();
      renderList();
    },
  };
}
