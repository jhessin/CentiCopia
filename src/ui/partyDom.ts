/**
 * Typed DOM lookups for the party page (editor, aliases, merge/split forms).
 * Input: none. Output: typed element references. Depends on getElement.
 */
import { getElement } from './getElement';

export const partyForm = getElement<HTMLFormElement>('#party-form');
export const partyNameInput = getElement<HTMLInputElement>('#party-name');
export const addPartyButton =
  getElement<HTMLButtonElement>('#add-party-button');
export const refreshPartiesButton = getElement<HTMLButtonElement>(
  '#refresh-parties-button',
);
export const partyList = getElement<HTMLUListElement>('#party-list');
export const partyCount = getElement<HTMLParagraphElement>('#party-count');
export const partyEditorPanel = getElement<HTMLElement>('#party-editor-panel');
export const partyEditorName =
  getElement<HTMLParagraphElement>('#party-editor-name');
export const partyEditForm = getElement<HTMLFormElement>('#party-edit-form');
export const editPartyNameInput =
  getElement<HTMLInputElement>('#edit-party-name');
export const editPartyPhoneInput =
  getElement<HTMLInputElement>('#edit-party-phone');
export const editPartyEmailInput =
  getElement<HTMLInputElement>('#edit-party-email');
export const editPartyAddressLine1Input = getElement<HTMLInputElement>(
  '#edit-party-address-line1',
);
export const editPartyAddressLine2Input = getElement<HTMLInputElement>(
  '#edit-party-address-line2',
);
export const editPartyCityInput =
  getElement<HTMLInputElement>('#edit-party-city');
export const editPartyStateInput =
  getElement<HTMLInputElement>('#edit-party-state');
export const editPartyZipInput =
  getElement<HTMLInputElement>('#edit-party-zip');
export const savePartyButton =
  getElement<HTMLButtonElement>('#save-party-button');
export const cancelPartyEditButton =
  getElement<HTMLButtonElement>('#cancel-party-edit');
export const editPartyAliasInput = getElement<HTMLInputElement>(
  '#edit-party-alias-input',
);
export const addPartyAliasButton = getElement<HTMLButtonElement>(
  '#add-party-alias-button',
);
export const editPartyAliasList = getElement<HTMLUListElement>(
  '#edit-party-alias-list',
);
export const mergePartiesForm = getElement<HTMLFormElement>(
  '#merge-parties-form',
);
export const mergeKeepPartySelect =
  getElement<HTMLSelectElement>('#merge-keep-party');
export const mergeRemoveFilterInput = getElement<HTMLInputElement>(
  '#merge-remove-filter',
);
export const mergeRemoveOptions = getElement<HTMLDivElement>(
  '#merge-remove-options',
);
export const mergeRemoveHint =
  getElement<HTMLParagraphElement>('#merge-remove-hint');
export const mergePartiesButton = getElement<HTMLButtonElement>(
  '#merge-parties-button',
);
export const splitPartyForm = getElement<HTMLFormElement>('#split-party-form');
export const splitSourcePartySelect = getElement<HTMLSelectElement>(
  '#split-source-party',
);
export const splitNewNameInput =
  getElement<HTMLInputElement>('#split-new-name');
export const splitAliasHint =
  getElement<HTMLParagraphElement>('#split-alias-hint');
export const splitAliasOptions = getElement<HTMLDivElement>(
  '#split-alias-options',
);
export const splitPartyButton = getElement<HTMLButtonElement>(
  '#split-party-button',
);
