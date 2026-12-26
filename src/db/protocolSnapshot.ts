/**
 * Snapshot and recovery message shapes for the worker protocol.
 * Inputs: none. Outputs: the command/response variants protocol.ts folds
 * into its unions. Split out so neither protocol file crosses the line cap;
 * file bytes travel as transferable ArrayBuffers.
 */

import type { RecoveryInfo, SnapshotValidation } from './types';

/** Commands that move whole database files or resolve startup recovery. */
export type SnapshotCommand =
  | { type: 'exportSnapshot' }
  | { type: 'validateSnapshot'; bytes: ArrayBuffer }
  | { type: 'restoreSnapshot'; bytes: ArrayBuffer }
  | { type: 'exportQuarantined' }
  | { type: 'startFresh' };

/** Responses for snapshot commands plus the startup recovery notice. */
export type SnapshotResponse =
  | {
      // Startup found an unusable database and quarantined it. The worker
      // stays alive for recovery commands; normal commands are refused
      // until a restore, JSON import, or start-fresh resolves it.
      type: 'recovery';
      sqliteVersion: string;
      recovery: RecoveryInfo;
    }
  | {
      type: 'snapshotExported';
      id: number;
      bytes: ArrayBuffer;
      schemaVersion: number;
      sizeBytes: number;
    }
  | {
      type: 'snapshotValidated';
      id: number;
      validation: SnapshotValidation;
    }
  | {
      type: 'snapshotRestored';
      id: number;
      schemaVersion: number;
      keptPreRestore: boolean;
    }
  | {
      type: 'quarantinedExported';
      id: number;
      bytes: ArrayBuffer;
      fileName: string;
      sizeBytes: number;
    }
  | {
      type: 'freshStarted';
      id: number;
      schemaVersion: number;
    };
