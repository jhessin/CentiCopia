/** Contract tests for the fuzzy filter matcher used by merge-party search. */

import { describe, expect, it } from 'vitest';
import { fuzzyMatch } from '../src/core/fuzzy';

describe('fuzzyMatch', () => {
  it('matches when query characters appear in order', () => {
    expect(fuzzyMatch('ace', 'Acme East')).toBe(true);
    expect(fuzzyMatch('aw', 'Acme West')).toBe(true);
  });

  it('is case-insensitive and ignores surrounding query spaces', () => {
    expect(fuzzyMatch('  ACME  ', 'acme west')).toBe(true);
  });

  it('rejects out-of-order or missing characters', () => {
    expect(fuzzyMatch('eca', 'Acme')).toBe(false);
    expect(fuzzyMatch('zz', 'Acme')).toBe(false);
  });

  it('treats an empty query as matching everything', () => {
    expect(fuzzyMatch('', 'Anything')).toBe(true);
    expect(fuzzyMatch('   ', 'Anything')).toBe(true);
  });
});
