/**
 * Unit tests for the plain-language database-file wording. These pin the
 * exact sentences shown before a restore replaces the user's data.
 */

import { describe, expect, it } from 'vitest';
import {
  formatFileSize,
  snapshotDownloadedMessage,
  snapshotPreviewMessage,
  snapshotRestoreConfirmMessage,
} from '../src/ui/snapshotMessages';

describe('formatFileSize', () => {
  it('formats bytes, KB, and MB plainly', () => {
    expect(formatFileSize(512)).toBe('512 bytes');
    expect(formatFileSize(812 * 1024)).toBe('812 KB');
    expect(formatFileSize(1.4 * 1024 * 1024)).toBe('1.4 MB');
  });
});

describe('snapshotPreviewMessage', () => {
  it('describes a valid file with counts and changes nothing yet', () => {
    const message = snapshotPreviewMessage({
      valid: true,
      schemaVersion: 9,
      sizeBytes: 812 * 1024,
      accountCount: 6,
      transactionCount: 123,
    });
    expect(message).toContain('good CentiCopia database file');
    expect(message).toContain('812 KB');
    expect(message).toContain('schema 9');
    expect(message).toContain('6 accounts and 123 transactions');
    expect(message).toContain('Nothing has changed yet.');
  });

  it('shows the plain-language reason for an invalid file', () => {
    const message = snapshotPreviewMessage({
      valid: false,
      reason: 'This file is not a SQLite database file.',
      sizeBytes: 100,
    });
    expect(message).toBe('This file is not a SQLite database file.');
  });
});

describe('snapshotRestoreConfirmMessage', () => {
  it('promises the pre-restore copy when one will be kept', () => {
    expect(snapshotRestoreConfirmMessage(true)).toContain(
      'copy of your current database is kept',
    );
  });

  it('promises the set-aside file is kept during recovery', () => {
    expect(snapshotRestoreConfirmMessage(false)).toContain(
      'set-aside database file is kept',
    );
  });
});

describe('snapshotDownloadedMessage', () => {
  it('confirms size and schema', () => {
    const message = snapshotDownloadedMessage(812 * 1024, 9);
    expect(message).toContain('812 KB');
    expect(message).toContain('schema 9');
  });
});
