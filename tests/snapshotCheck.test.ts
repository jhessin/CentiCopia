/**
 * Unit tests for the pure snapshot header checks and startup classification.
 * These cover the corrupt-file rejections Phase 0 promises (truncated, wrong
 * magic, newer schema) without needing OPFS. The worker's deeper checks
 * (integrity_check, schema, file swap) need a real browser and are not
 * covered here — see ARCHITECTURE.md known limitations.
 */

import { describe, expect, it } from 'vitest';
import {
  checkSnapshotHeader,
  classifyStartup,
  quarantineFileName,
  SUPPORTED_SCHEMA_VERSION,
} from '../src/db/snapshotCheck';

/**
 * Build fake SQLite file bytes with a valid header.
 * Inputs: page size, page count, user_version, and optional total length
 * (shorter than pageSize*pageCount simulates a truncated file).
 */
function fakeSqliteBytes(input: {
  pageSize?: number;
  pageCount?: number;
  userVersion?: number;
  totalBytes?: number;
}): Uint8Array {
  const pageSize = input.pageSize ?? 4096;
  const pageCount = input.pageCount ?? 3;
  const total = input.totalBytes ?? pageSize * pageCount;
  const bytes = new Uint8Array(total);
  const magic = 'SQLite format 3\0';
  for (let i = 0; i < magic.length; i++) bytes[i] = magic.charCodeAt(i);
  bytes[16] = Math.floor(pageSize / 256);
  bytes[17] = pageSize % 256;
  const writeUint32 = (offset: number, value: number): void => {
    bytes[offset] = Math.floor(value / 0x1000000) % 256;
    bytes[offset + 1] = Math.floor(value / 0x10000) % 256;
    bytes[offset + 2] = Math.floor(value / 0x100) % 256;
    bytes[offset + 3] = value % 256;
  };
  writeUint32(28, pageCount);
  writeUint32(60, input.userVersion ?? SUPPORTED_SCHEMA_VERSION);
  return bytes;
}

describe('checkSnapshotHeader', () => {
  it('accepts a complete file at the supported schema version', () => {
    const result = checkSnapshotHeader(fakeSqliteBytes({}));
    expect(result.ok).toBe(true);
    expect(result.schemaVersion).toBe(SUPPORTED_SCHEMA_VERSION);
    expect(result.expectedSizeBytes).toBe(4096 * 3);
  });

  it('accepts an older schema version (migrations run after restore)', () => {
    const result = checkSnapshotHeader(fakeSqliteBytes({ userVersion: 8 }));
    expect(result.ok).toBe(true);
    expect(result.schemaVersion).toBe(8);
  });

  it('rejects a file too small to hold a header', () => {
    const result = checkSnapshotHeader(new Uint8Array(40));
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('too small');
  });

  it('rejects a file without the SQLite magic header', () => {
    const bytes = fakeSqliteBytes({});
    bytes[0] = 'X'.charCodeAt(0);
    const result = checkSnapshotHeader(bytes);
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('not a SQLite database file');
  });

  it('rejects a truncated file whose header promises more bytes', () => {
    const result = checkSnapshotHeader(
      fakeSqliteBytes({ pageCount: 10, totalBytes: 4096 * 3 }),
    );
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('incomplete or damaged');
    expect(result.expectedSizeBytes).toBe(4096 * 10);
  });

  it('rejects a newer schema with update-first wording', () => {
    const result = checkSnapshotHeader(
      fakeSqliteBytes({ userVersion: SUPPORTED_SCHEMA_VERSION + 1 }),
    );
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('newer version of CentiCopia');
    expect(result.schemaVersion).toBe(SUPPORTED_SCHEMA_VERSION + 1);
  });

  it('handles the 65536 page-size encoding (header value 1)', () => {
    const bytes = fakeSqliteBytes({ pageSize: 65536, pageCount: 1 });
    bytes[16] = 0;
    bytes[17] = 1;
    const result = checkSnapshotHeader(bytes);
    expect(result.ok).toBe(true);
    expect(result.expectedSizeBytes).toBe(65536);
  });
});

describe('classifyStartup', () => {
  it('creates the schema for a brand-new empty file', () => {
    expect(classifyStartup({ pageCount: 0, schemaValid: false })).toBe(
      'create-fresh',
    );
  });

  it('opens a valid existing database', () => {
    expect(classifyStartup({ pageCount: 12, schemaValid: true })).toBe('open');
  });

  it('quarantines an existing database that fails the schema check', () => {
    // The Phase 0 rule: content that fails checks is set aside, never
    // deleted and never silently replaced with a fresh database.
    expect(classifyStartup({ pageCount: 12, schemaValid: false })).toBe(
      'quarantine',
    );
  });
});

describe('quarantineFileName', () => {
  it('builds a timestamped absolute pool path', () => {
    const name = quarantineFileName(new Date('2026-12-26T15:44:00.000Z'));
    expect(name).toBe(
      '/centicopia-quarantined-2026-12-26T15-44-00-000Z.sqlite3',
    );
  });
});
