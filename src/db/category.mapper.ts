import type { Category, CategoryKind } from './types';

export interface CategoryRow {
  id: string;
  name: string;
  kind: CategoryKind;
  is_default: number;
}

export function mapCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    isDefault: row.is_default === 1,
  };
}

export function isCategoryRow(value: unknown): value is CategoryRow {
  if (typeof value !== 'object' || value === null) return false;

  const row = value as Record<string, unknown>;

  return (
    typeof row.id === 'string' &&
    typeof row.name === 'string' &&
    (row.kind === 'income' || row.kind === 'expense') &&
    (row.is_default === 0 || row.is_default === 1)
  );
}
