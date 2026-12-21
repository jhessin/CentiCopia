/**
 * Contract tests for pure backup preview/import/export helpers. These protect
 * the wording shown before import and the data shape sent to the worker.
 */

import { describe, expect, it } from 'vitest';
import {
  backupPreviewMessage,
  buildExportPayload,
  buildImportPayload,
  validateBackupForPreview,
} from '../src/ui/backupPayload';

const backup = {
  formatVersion: 1,
  data: {
    accounts: [{ id: 'a1' }],
    parties: [],
    categories: [{ id: 'c1' }, { id: 'c2' }],
    transactions: [],
  },
};

describe('backup preview helpers', () => {
  it('validates version and data shape', () => {
    expect(validateBackupForPreview(backup)).toBe(backup.data);
    expect(() => validateBackupForPreview({ data: {} })).toThrow(
      'This file is missing a valid version number.',
    );
    expect(() =>
      validateBackupForPreview({ formatVersion: 2, data: {} }),
    ).toThrow(
      'This backup was made by a newer version of CentiCopia. Update the app to import it.',
    );
    expect(() => validateBackupForPreview({ formatVersion: 1 })).toThrow(
      'This file does not look like a CentiCopia export.',
    );
  });

  it('renders the same preview sentence', () => {
    expect(backupPreviewMessage(backup.data)).toBe(
      'Preview (not applied yet): 1 accounts, 0 parties, 2 categories, 0 transactions.',
    );
  });

  it('normalizes missing arrays before applying an import', () => {
    expect(buildImportPayload({ formatVersion: 1, data: {} })).toEqual({
      formatVersion: 1,
      accounts: [],
      parties: [],
      categories: [],
      transactions: [],
    });
    expect(buildImportPayload(backup)).toMatchObject({
      formatVersion: 1,
      accounts: backup.data.accounts,
      categories: backup.data.categories,
    });
  });

  it('wraps export data in the versioned download envelope', () => {
    const payload = buildExportPayload({
      formatVersion: 1,
      accounts: [],
      parties: [],
      categories: [],
      transactions: [],
    });

    expect(payload.formatVersion).toBe(1);
    expect(payload.app).toEqual({ name: 'CentiCopia', exportSource: 'web' });
    expect(payload.data).toEqual({
      accounts: [],
      parties: [],
      categories: [],
      transactions: [],
    });
    expect(typeof payload.exportedAt).toBe('string');
  });
});
