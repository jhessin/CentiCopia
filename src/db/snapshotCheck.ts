/**
 * Pure checks on SQLite snapshot bytes and startup state. Inputs: raw file
 * bytes or startup facts. Outputs: plain-language verdicts. No database, OPFS,
 * or DOM access, so every rule here is unit tested directly. The worker runs
 * the deeper checks (integrity, schema) only after these pass.
 */

/** Newest SQLite schema (PRAGMA user_version) this app build understands. */
export const SUPPORTED_SCHEMA_VERSION = 9;

/** First 16 bytes of every SQLite database file, including the final NUL. */
const SQLITE_MAGIC = 'SQLite format 3\0';

/** The fixed-size database header at the start of every SQLite file. */
const HEADER_BYTES = 100;

/** Result of the pure header check on snapshot bytes. */
export interface SnapshotHeaderCheck {
  ok: boolean;
  /** Plain-language reason when ok is false. */
  reason?: string;
  /** PRAGMA user_version read from the header, when readable. */
  schemaVersion?: number;
  /** Size the header says the file should be, when readable. */
  expectedSizeBytes?: number;
}

/**
 * Read one big-endian 32-bit integer from the header.
 * Inputs: bytes and offset. Output: the unsigned value.
 */
function readUint32(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] * 0x1000000 +
    bytes[offset + 1] * 0x10000 +
    bytes[offset + 2] * 0x100 +
    bytes[offset + 3]
  );
}

/**
 * Check that bytes look like a complete SQLite file this app can open.
 * Inputs: candidate file bytes. Output: verdict with a plain-language reason.
 * This catches wrong files, truncated downloads, and databases made by a
 * newer CentiCopia before the worker spends effort opening anything.
 */
export function checkSnapshotHeader(bytes: Uint8Array): SnapshotHeaderCheck {
  if (bytes.length < HEADER_BYTES) {
    return {
      ok: false,
      reason:
        'This file is too small to be a CentiCopia database file. ' +
        'It may be empty or only partly downloaded.',
    };
  }

  const magic = String.fromCharCode(...bytes.slice(0, 16));
  if (magic !== SQLITE_MAGIC) {
    return {
      ok: false,
      reason:
        'This file is not a SQLite database file. ' +
        'Choose a .sqlite3 database file downloaded from CentiCopia.',
    };
  }

  // Header layout (SQLite file format): page size is a 2-byte value at
  // offset 16 (the value 1 means 65536), the database size in pages is at
  // offset 28, and PRAGMA user_version is stored at offset 60.
  const rawPageSize = bytes[16] * 256 + bytes[17];
  const pageSize = rawPageSize === 1 ? 65536 : rawPageSize;
  const pageCount = readUint32(bytes, 28);
  const schemaVersion = readUint32(bytes, 60);
  const expectedSizeBytes = pageSize * pageCount;

  if (pageSize === 0 || pageCount === 0 || bytes.length < expectedSizeBytes) {
    return {
      ok: false,
      schemaVersion,
      expectedSizeBytes,
      reason:
        'This database file looks incomplete or damaged ' +
        `(it is ${bytes.length} bytes, but its header says it should be ` +
        `${expectedSizeBytes} bytes). Try downloading or copying it again.`,
    };
  }

  if (schemaVersion > SUPPORTED_SCHEMA_VERSION) {
    return {
      ok: false,
      schemaVersion,
      expectedSizeBytes,
      reason:
        `This database was made by a newer version of CentiCopia ` +
        `(schema ${schemaVersion}; this version understands up to ` +
        `${SUPPORTED_SCHEMA_VERSION}). Update CentiCopia first, then restore.`,
    };
  }

  return { ok: true, schemaVersion, expectedSizeBytes };
}

/** What startup should do with the local database file it found. */
export type StartupDecision = 'create-fresh' | 'open' | 'quarantine';

/**
 * Decide startup handling from two facts about the existing file.
 * Inputs: page count (0 means a brand-new empty file) and whether the schema
 * checks passed. Output: the decision. The rule that matters: a file with
 * content that fails the schema check is quarantined, never deleted and
 * never silently replaced — it may be the user's only copy of their data.
 */
export function classifyStartup(input: {
  pageCount: number;
  schemaValid: boolean;
}): StartupDecision {
  if (input.pageCount === 0) return 'create-fresh';
  return input.schemaValid ? 'open' : 'quarantine';
}

/**
 * Build the pool file name for a quarantined database.
 * Input: when the quarantine happened. Output: an absolute SAHPool path.
 * The timestamp keeps repeated quarantines from overwriting each other.
 */
export function quarantineFileName(when: Date): string {
  const stamp = when.toISOString().replace(/[:.]/g, '-');
  return `/centicopia-quarantined-${stamp}.sqlite3`;
}
