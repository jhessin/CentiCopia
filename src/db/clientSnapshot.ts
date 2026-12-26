/**
 * Snapshot and recovery methods for the database client. Input: file bytes
 * chosen by the user. Output: snapshot bytes, validation verdicts, and
 * restore results. Split from client.ts so neither file crosses the
 * 200-line cap; DatabaseClient extends this class, so the UI still sees one
 * client with every method.
 */

import { DatabaseClientBase } from './clientBase';
import type { SnapshotValidation } from './types';

/** A downloaded snapshot file plus the facts the UI shows about it. */
export interface SnapshotFile {
  bytes: Uint8Array;
  schemaVersion: number;
  sizeBytes: number;
}

export class DatabaseSnapshotClient extends DatabaseClientBase {
  /** Export the live database as one SQLite file's bytes. */
  public async exportSnapshot(): Promise<SnapshotFile> {
    const response = await this.send({ type: 'exportSnapshot' });
    if (response.type !== 'snapshotExported')
      throw new Error('Unexpected database response.');
    return {
      bytes: new Uint8Array(response.bytes),
      schemaVersion: response.schemaVersion,
      sizeBytes: response.sizeBytes,
    };
  }

  /**
   * Validate a candidate file for the restore preview. The bytes are copied
   * before transfer so the caller keeps its copy for the actual restore.
   */
  public async validateSnapshot(
    bytes: Uint8Array,
  ): Promise<SnapshotValidation> {
    const copy = bytes.slice();
    const response = await this.send(
      { type: 'validateSnapshot', bytes: copy.buffer as ArrayBuffer },
      [copy.buffer as ArrayBuffer],
    );
    if (response.type !== 'snapshotValidated')
      throw new Error('Unexpected database response.');
    return response.validation;
  }

  /**
   * Restore a validated file over the live database. The worker validates
   * again and keeps a pre-restore copy; this only reports the outcome.
   */
  public async restoreSnapshot(
    bytes: Uint8Array,
  ): Promise<{ schemaVersion: number; keptPreRestore: boolean }> {
    const copy = bytes.slice();
    const response = await this.send(
      { type: 'restoreSnapshot', bytes: copy.buffer as ArrayBuffer },
      [copy.buffer as ArrayBuffer],
    );
    if (response.type !== 'snapshotRestored')
      throw new Error('Unexpected database response.');
    return {
      schemaVersion: response.schemaVersion,
      keptPreRestore: response.keptPreRestore,
    };
  }

  /** Download the quarantined database file during recovery. */
  public async exportQuarantined(): Promise<{
    bytes: Uint8Array;
    fileName: string;
    sizeBytes: number;
  }> {
    const response = await this.send({ type: 'exportQuarantined' });
    if (response.type !== 'quarantinedExported')
      throw new Error('Unexpected database response.');
    return {
      bytes: new Uint8Array(response.bytes),
      fileName: response.fileName,
      sizeBytes: response.sizeBytes,
    };
  }

  /** Start with an empty database after recovery (quarantine preserved). */
  public async startFresh(): Promise<{ schemaVersion: number }> {
    const response = await this.send({ type: 'startFresh' });
    if (response.type !== 'freshStarted')
      throw new Error('Unexpected database response.');
    return { schemaVersion: response.schemaVersion };
  }
}
