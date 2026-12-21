/**
 * Category handlers for the worker. Inputs: category request payloads.
 * Output: DatabaseResponse messages. Side effects: CRUD and default changes.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';
import { normalizeName } from '../../core/names';
import type { DatabaseRequest, DatabaseResponse } from '../protocol';
import type { Category, CategoryKind } from '../types';
import { mapCategory, isCategoryRow } from '../category.mapper';

function setCategoryDefault(
  db: Database,
  categoryId: string,
  kind: CategoryKind,
): void {
  db.transaction((): void => {
    db.exec({
      sql: 'UPDATE categories SET is_default = 0 WHERE kind = ?',
      bind: [kind],
    });
    db.exec({
      sql: 'UPDATE categories SET is_default = 1 WHERE id = ?',
      bind: [categoryId],
    });
  });
}

export function handleGetCategories(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'getCategories' }>,
): DatabaseResponse {
  const rows: unknown[] = db.selectObjects(`
    SELECT id, name, kind, is_default
    FROM categories
    WHERE is_archived = 0
    ORDER BY kind, name
  `);

  const categories: Category[] = rows.map((row: unknown): Category => {
    if (!isCategoryRow(row)) throw new Error('Unexpected category row shape.');
    return mapCategory(row);
  });

  return { id: request.id, type: 'categories', categories };
}

export function handleCreateCategory(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'createCategory' }>,
): DatabaseResponse {
  const name: string = normalizeName('Category', request.input.name);
  const kind: CategoryKind = request.input.kind;

  const row: unknown = db.selectObject(
    'INSERT INTO categories (id, name, kind) VALUES (?, ?, ?) RETURNING id, name, kind, is_default',
    [crypto.randomUUID(), name, kind],
  );
  if (!isCategoryRow(row)) throw new Error('Category creation failed.');

  return {
    id: request.id,
    type: 'categoryCreated',
    category: mapCategory(row),
  };
}

export function handleSetDefaultCategory(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'setDefaultCategory' }>,
): DatabaseResponse {
  const row: unknown = db.selectObject(
    'SELECT id, name, kind, is_default FROM categories WHERE id = ?',
    [request.categoryId],
  );
  if (!isCategoryRow(row)) throw new Error('Category not found.');
  setCategoryDefault(db, row.id, row.kind);
  return { id: request.id, type: 'defaultCategoryChanged' };
}

export function handleUpdateCategoryName(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'updateCategoryName' }>,
): DatabaseResponse {
  const name: string = normalizeName('Category', request.input.name);
  const row: unknown = db.selectObject(
    'UPDATE categories SET name = ? WHERE id = ? RETURNING id, name, kind, is_default',
    [name, request.categoryId],
  );
  if (!isCategoryRow(row)) throw new Error('Category not found.');
  return {
    id: request.id,
    type: 'categoryUpdated',
    category: mapCategory(row),
  };
}

export function handleRemoveCategory(
  db: Database,
  request: Extract<DatabaseRequest, { type: 'removeCategory' }>,
): DatabaseResponse {
  const row: unknown = db.selectObject(
    'SELECT id, name, kind, is_default FROM categories WHERE id = ?',
    [request.categoryId],
  );
  if (!isCategoryRow(row)) throw new Error('Category not found.');
  if (row.is_default === 1) {
    throw new Error(
      'Make another category the default before removing this one.',
    );
  }

  const used: unknown = db.selectValue(
    'SELECT 1 FROM entries WHERE category_id = ? LIMIT 1',
    [request.categoryId],
  );
  if (used !== undefined) {
    throw new Error(
      'This category is used by a transaction and cannot be removed.',
    );
  }

  db.exec({
    sql: 'DELETE FROM categories WHERE id = ?',
    bind: [request.categoryId],
  });
  return { id: request.id, type: 'categoryRemoved' };
}
