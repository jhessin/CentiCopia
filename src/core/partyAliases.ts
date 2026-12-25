/**
 * Pure parsing and deduplication for typed alias lists. Inputs: text from the
 * alias field and an existing alias list. Outputs: normalized alias names.
 * No DOM or database access, so the rules are easy to unit test.
 */

import { nameKey, normalizeName } from './names';

/**
 * Split comma- or newline-separated alias input into trimmed names.
 * Input: raw text. Output: valid alias names. Throws on an over-long name.
 * Empty pieces are ignored so trailing commas are harmless.
 */
export function parseAliasInput(text: string): string[] {
  return text
    .split(/[,\r\n]+/)
    .map((piece: string): string => piece.trim())
    .filter((piece: string): boolean => piece.length > 0)
    .map((piece: string): string => normalizeName('Alias', piece));
}

/**
 * Add new aliases to a list, ignoring case-insensitive duplicates.
 * Inputs: existing aliases and candidate aliases. Output: merged list.
 */
export function mergeAliasList(
  existing: readonly string[],
  additions: readonly string[],
): string[] {
  const seen: Set<string> = new Set(existing.map(nameKey));
  const result: string[] = [...existing];
  for (const candidate of additions) {
    const key: string = nameKey(candidate);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(candidate);
  }
  return result;
}
