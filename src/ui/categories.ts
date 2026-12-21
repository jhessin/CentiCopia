/**
 * Expense/income category lists, editor, default/remove actions, and name
 * checks. Inputs: state.allCategories and category form fields. Outputs: DB
 * writes, category DOM, and refreshed transaction category select.
 */

import { html, render, type TemplateResult } from 'lit-html';
import type { Category } from '../db/types';
import { categoryNameIsAvailable } from './categoryNames';
import * as dom from './dom';
import { state } from './state';
import type { ViewDeps, ViewHandles } from './types';

/** The category part of the shared view handle object. */
export type CategoriesView = Pick<
  ViewHandles,
  'renderCategories' | 'refreshCategories' | 'closeCategoryEditor'
>;

/**
 * Wire category list and editor listeners.
 * Input: shared UI dependencies. Output: render/refresh/close handles.
 */
export function setupCategories(deps: ViewDeps): CategoriesView {
  /**
   * Populate the editor from a category and reveal it.
   * Input: category. Output: none. Side effect: editor DOM and state.
   */
  function openCategoryEditor(category: Category): void {
    state.editingCategory = category;
    dom.categoryEditorName.textContent = `${category.kind} category${
      category.isDefault ? ' — current default' : ''
    }`;
    dom.editCategoryNameInput.value = category.name;
    dom.categoryEditorPanel.hidden = false;
  }

  /**
   * Clear the editing flag and hide/reset the editor.
   * Inputs: none. Output: none. Side effects: editor DOM and state.
   */
  function closeCategoryEditor(): void {
    state.editingCategory = null;
    dom.categoryEditorPanel.hidden = true;
    dom.categoryEditForm.reset();
  }

  /**
   * Build one category list row with its available actions.
   * Input: category. Output: lit-html template; callbacks open/edit/remove.
   */
  function categoryItem(category: Category): TemplateResult {
    return html`<li class="account-item">
      <span
        >${category.isDefault ? `${category.name} (default)` : category.name}</span
      >
      <button
        type="button"
        class="secondary-button"
        @click=${(): void => openCategoryEditor(category)}
      >
        Edit
      </button>
      ${
        !category.isDefault
          ? html`<button
                type="button"
                class="secondary-button"
                @click=${(): void => makeCategoryDefault(category)}
              >
                Make default
              </button>
              <button
                type="button"
                class="secondary-button"
                @click=${(): void => removeCategory(category)}
              >
                Remove
              </button>`
          : ''
      }
    </li>`;
  }

  /**
   * Render expense and income category lists.
   * Input: categories to show (defaults to state.allCategories). Output: DOM.
   */
  function renderCategories(
    categories: Category[] = state.allCategories,
  ): void {
    dom.categoryCount.textContent = `${categories.length} categories`;

    // Each list keeps the original source order after filtering by kind.
    render(
      html`${categories
        .filter((category: Category): boolean => category.kind === 'expense')
        .map(categoryItem)}`,
      dom.expenseCategoryList,
    );
    render(
      html`${categories
        .filter((category: Category): boolean => category.kind === 'income')
        .map(categoryItem)}`,
      dom.incomeCategoryList,
    );
  }

  /**
   * Promote a category to default, then refresh the list.
   * Input: category. Output: none; runs through runAction.
   */
  function makeCategoryDefault(category: Category): void {
    void deps.actions.runAction(async (): Promise<void> => {
      await deps.database.setDefaultCategory(category.id);
      closeCategoryEditor();
      await deps.views.refreshCategories();
    }, 'Default category changed.');
  }

  /**
   * Remove a category and close its editor if needed.
   * Input: category. Output: none; runs through runAction.
   */
  function removeCategory(category: Category): void {
    void deps.actions.runAction(async (): Promise<void> => {
      await deps.database.removeCategory(category.id);
      if (state.editingCategory?.id === category.id) closeCategoryEditor();
      await deps.views.refreshCategories();
    }, 'Category removed.');
  }

  /**
   * Fetch categories and refresh lists and the transaction category select.
   * Inputs: none. Output: resolves when renders finish.
   */
  async function refreshCategories(): Promise<void> {
    state.allCategories = await deps.database.getCategories();
    renderCategories();
    const kind: string = dom.transactionKindSelect.value;
    deps.views.fillCategorySelect(kind === 'income' ? 'income' : 'expense');
    deps.views.syncTransactionFields();
  }

  dom.cancelCategoryEditButton.addEventListener('click', (): void => {
    closeCategoryEditor();
  });

  dom.categoryForm.addEventListener('submit', (event: SubmitEvent): void => {
    event.preventDefault();
    const name: string = dom.categoryNameInput.value.trim();
    const kind: string = dom.categoryKindSelect.value;
    if (kind !== 'income' && kind !== 'expense') return;
    if (!categoryNameIsAvailable(state.allCategories, deps.actions, name, kind))
      return;

    void deps.actions.runAction(async (): Promise<void> => {
      await deps.database.createCategory({ name, kind });
      await deps.views.refreshCategories();
      dom.categoryForm.reset();
    }, 'Category created successfully.');
  });

  dom.categoryEditForm.addEventListener(
    'submit',
    (event: SubmitEvent): void => {
      event.preventDefault();
      const category: Category | null = state.editingCategory;
      if (category === null) return;

      const name: string = dom.editCategoryNameInput.value.trim();
      if (
        !categoryNameIsAvailable(
          state.allCategories,
          deps.actions,
          name,
          category.kind,
          category.id,
        )
      )
        return;

      void deps.actions.runAction(async (): Promise<void> => {
        await deps.database.updateCategoryName(category.id, { name });
        await deps.views.refreshCategories();
        closeCategoryEditor();
      }, 'Category updated successfully.');
    },
  );

  dom.refreshCategoriesButton.addEventListener('click', (): void => {
    void deps.actions.runAction(
      refreshCategories,
      'Categories refreshed successfully.',
    );
  });

  return { renderCategories, refreshCategories, closeCategoryEditor };
}
