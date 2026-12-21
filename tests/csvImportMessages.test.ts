/**
 * Contract tests for the CSV screen's result wording. These protect the exact
 * sentences Jim sees after an import without needing a DOM.
 */

import { describe, expect, it } from 'vitest';
import {
  csvImportFinalMessage,
  csvImportResultMessage,
} from '../src/ui/csvImportMessages';

const result = {
  imported: 12,
  skippedDuplicates: 3,
  accountsCreated: 2,
  partiesCreated: 4,
  categoriesCreated: 5,
};

describe('csvImportMessages', () => {
  it('keeps the full result sentence', () => {
    expect(csvImportResultMessage(result)).toBe(
      'Imported 12 transaction(s); skipped 3 possible duplicate(s); ' +
        'added 2 account(s), 4 party/parties, and 5 category/categories.',
    );
  });

  it('keeps the short sentence left after clearing the form', () => {
    expect(csvImportFinalMessage(result)).toBe(
      'Imported 12 transaction(s); skipped 3 possible duplicate(s).',
    );
  });
});
