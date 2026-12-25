/** Pure alias input parsing and deduplication rules used by the party editor. */

import { describe, expect, it } from 'vitest';
import { mergeAliasList, parseAliasInput } from '../src/core/partyAliases';

describe('party alias input', () => {
  it('splits commas and newlines, trims spaces, and ignores blanks', () => {
    expect(parseAliasInput(' Acme Corp ,,\n  ACME LTD \r\n, ')).toEqual([
      'Acme Corp',
      'ACME LTD',
    ]);
  });

  it('rejects names longer than 100 characters', () => {
    expect((): string[] => parseAliasInput('x'.repeat(101))).toThrow(
      /1-100 characters/,
    );
  });

  it('ignores case-insensitive duplicates when adding aliases', () => {
    expect(
      mergeAliasList(
        ['Acme Corp', 'Acme Ltd'],
        [' acme corp ', 'Acme West', 'ACME WEST'],
      ),
    ).toEqual(['Acme Corp', 'Acme Ltd', 'Acme West']);
  });
});
