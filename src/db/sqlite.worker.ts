/**
 * Worker entry and request dispatcher. Input: DatabaseRequest messages from
 * the main thread. Output: DatabaseResponse messages. This is the only file
 * that owns the worker message boundary; SQL logic lives in handlers. When
 * startup quarantines the database, only recovery commands run until the
 * user restores, imports, or starts fresh.
 */

import type { Database } from '@sqlite.org/sqlite-wasm';
import { createFreshDatabase, type DatabaseContext } from './context';
import { handleGetExportData } from './handlers/export';
import { handleApplyImport } from './handlers/import';
import { handleImportCsv } from './handlers/csv';
import { handleResetData } from './handlers/reset';
import {
  handleExportQuarantined,
  handleExportSnapshot,
  handleRestoreSnapshot,
  handleStartFresh,
  handleValidateSnapshot,
} from './handlers/snapshot';
import { ensureQuarantineSafe } from './handlers/snapshotValidate';
import {
  handleCreateAccount,
  handleGetAccounts,
  handleUpdateAccount,
} from './handlers/accounts';
import {
  handleCreateParty,
  handleGetParties,
  handleRemoveParty,
  handleUpdateParty,
} from './handlers/parties';
import {
  handleCreateCategory,
  handleGetCategories,
  handleRemoveCategory,
  handleSetDefaultCategory,
  handleUpdateCategoryName,
} from './handlers/categories';
import {
  handleCreateTransaction,
  handleGetTransactions,
  handleUpdateTransaction,
} from './handlers/transactions';
import {
  handleMergeParties,
  handleSplitParty,
} from './handlers/partyMergeSplit';
import { initializeDatabase } from './init';
import type { DatabaseRequest, DatabaseResponse } from './protocol';

/** Send an init failure to the main thread before any request can arrive. */
function postFatal(message: string): void {
  const response: DatabaseResponse = { type: 'fatal', message };
  self.postMessage(response);
}

/**
 * Post a response, transferring snapshot bytes instead of copying them.
 * Input: the response. Output: none; the buffer moves to the main thread.
 */
function postResponse(response: DatabaseResponse): void {
  if (
    response.type === 'snapshotExported' ||
    response.type === 'quarantinedExported'
  ) {
    // tsconfig uses the DOM lib, whose postMessage has no transfer list;
    // the worker global's version does. Narrow cast, explained here so the
    // next reader does not "fix" it back into a copy.
    const workerSelf = self as unknown as {
      postMessage(message: DatabaseResponse, transfer: Transferable[]): void;
    };
    workerSelf.postMessage(response, [response.bytes]);
  } else {
    self.postMessage(response);
  }
}

/**
 * Return the open database or refuse plainly during recovery.
 * Input: worker context. Output: the database. Normal commands call this so
 * a quarantined database can never be read or written by accident.
 */
function requireDb(context: DatabaseContext): Database {
  if (context.db === null) {
    throw new Error(
      'Your saved database needs recovery first. Restore a backup or ' +
        'start fresh from the recovery screen.',
    );
  }
  return context.db;
}

/**
 * Handlers that only need the open database, keyed by request type.
 * Snapshot/recovery commands and JSON import are handled in dispatch()
 * because they can run (or must run) without an open database.
 */
const DB_HANDLERS = {
  getAccounts: handleGetAccounts,
  getParties: handleGetParties,
  getCategories: handleGetCategories,
  getExportData: handleGetExportData,
  getTransactions: handleGetTransactions,
  createTransaction: handleCreateTransaction,
  updateTransaction: handleUpdateTransaction,
  importCsv: handleImportCsv,
  createAccount: handleCreateAccount,
  createCategory: handleCreateCategory,
  createParty: handleCreateParty,
  setDefaultCategory: handleSetDefaultCategory,
  updateCategoryName: handleUpdateCategoryName,
  removeCategory: handleRemoveCategory,
  removeParty: handleRemoveParty,
  updateParty: handleUpdateParty,
  resetData: handleResetData,
  updateAccount: handleUpdateAccount,
  mergeParties: handleMergeParties,
  splitParty: handleSplitParty,
} as const;

/**
 * Route one request to its handler.
 * Inputs: worker context and the request. Output: the response. Snapshot
 * handlers are async because pool importDb is; the rest stay synchronous.
 */
async function dispatch(
  context: DatabaseContext,
  request: DatabaseRequest,
): Promise<DatabaseResponse> {
  switch (request.type) {
    case 'exportSnapshot':
      return handleExportSnapshot(context, request);
    case 'validateSnapshot':
      return handleValidateSnapshot(context, request);
    case 'restoreSnapshot':
      return handleRestoreSnapshot(context, request);
    case 'exportQuarantined':
      return handleExportQuarantined(context, request);
    case 'startFresh':
      return handleStartFresh(context, request);
    case 'applyImport': {
      // JSON restore is a recovery path too: build a fresh database first,
      // but only once the quarantined file is preserved.
      if (context.db === null) {
        await ensureQuarantineSafe(context);
        context.db = createFreshDatabase(context.pool);
        context.recovery = null;
        context.schemaVersion = Number(
          context.db.selectValue('PRAGMA user_version'),
        );
      }
      return handleApplyImport(context.db, request);
    }
    default: {
      const handler = DB_HANDLERS[request.type];
      // The table is keyed by the same union, so this cast only bridges
      // TypeScript's inability to correlate key and request shape.
      return handler(requireDb(context), request as never);
    }
  }
}

initializeDatabase()
  .then((context: DatabaseContext): void => {
    self.onmessage = (event: MessageEvent<DatabaseRequest>): void => {
      const request = event.data;
      dispatch(context, request)
        .then(postResponse)
        .catch((error: unknown): void => {
          const message =
            error instanceof Error ? error.message : String(error);
          postResponse({ id: request.id, type: 'error', message });
        });
    };

    // No open database in recovery, so no sqlite_version to report.
    const sqliteVersion =
      context.db === null
        ? 'unknown (recovery)'
        : (context.db.selectValue('select sqlite_version()') as string);
    if (context.recovery !== null) {
      postResponse({
        type: 'recovery',
        sqliteVersion,
        recovery: context.recovery,
      });
    } else {
      postResponse({
        type: 'ready',
        sqliteVersion,
        schemaVersion: context.schemaVersion,
      });
    }
  })
  .catch((error: unknown): void => {
    const message = error instanceof Error ? error.message : String(error);
    postFatal(message);
  });
