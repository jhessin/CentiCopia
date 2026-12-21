/**
 * Category name availability check. Inputs: current categories, name, kind,
 * optional id to exclude, and the shared status actions. Output: boolean.
 * Side effects: status line and a confirmation prompt on a near match.
 */

import { findExactName, findNearName } from '../core/names';
import type { Category, CategoryKind } from '../db/types';
import type { UiActions } from './types';

/**
 * Reject exact duplicates and ask before accepting a near-duplicate name.
 * Inputs: categories to search, UiActions, candidate name, kind, except id.
 * Output: true when the name may be used.
 */
export function categoryNameIsAvailable(
  categories: Category[],
  actions: UiActions,
  name: string,
  kind: CategoryKind,
  exceptId?: string,
): boolean {
  const existingNames: string[] = categories
    .filter(
      (category: Category): boolean =>
        category.kind === kind && category.id !== exceptId,
    )
    .map((category: Category): string => category.name);
  const exact = findExactName(existingNames, name);
  if (exact !== undefined) {
    actions.setStatus(`A category named "${exact}" already exists.`, 'error');
    return false;
  }
  const near = findNearName(existingNames, name);
  if (near !== undefined) {
    const message = `A category named "${near}" already exists. Use "${name}" anyway?`;
    if (!window.confirm(message)) {
      actions.setStatus('Category changes cancelled.');
      return false;
    }
  }
  return true;
}
