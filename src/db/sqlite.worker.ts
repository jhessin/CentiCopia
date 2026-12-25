/**
 * Worker entry and request dispatcher. Input: DatabaseRequest messages from
 * the main thread. Output: DatabaseResponse messages. This is the only file
 * that owns the worker message boundary; SQL logic lives in handlers.
 */

import type { DatabaseRequest, DatabaseResponse } from './protocol';
import { initializeDatabase } from './init';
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
import { handleGetExportData } from './handlers/export';
import { handleApplyImport } from './handlers/import';
import { handleImportCsv } from './handlers/csv';
import { handleResetData } from './handlers/reset';
import {
  handleMergeParties,
  handleSplitParty,
} from './handlers/partyMergeSplit';

/** Send an init failure to the main thread before any request can arrive. */
function postFatal(message: string): void {
  const response: DatabaseResponse = { type: 'fatal', message };
  self.postMessage(response);
}

initializeDatabase()
  .then(({ db, schemaVersion }): void => {
    self.onmessage = (event: MessageEvent<DatabaseRequest>): void => {
      const request = event.data;

      try {
        let response: DatabaseResponse;

        switch (request.type) {
          case 'getAccounts':
            response = handleGetAccounts(db, request);
            break;
          case 'getParties':
            response = handleGetParties(db, request);
            break;
          case 'getCategories':
            response = handleGetCategories(db, request);
            break;
          case 'getExportData':
            response = handleGetExportData(db, request);
            break;
          case 'getTransactions':
            response = handleGetTransactions(db, request);
            break;
          case 'applyImport':
            response = handleApplyImport(db, request);
            break;
          case 'createTransaction':
            response = handleCreateTransaction(db, request);
            break;
          case 'updateTransaction':
            response = handleUpdateTransaction(db, request);
            break;
          case 'importCsv':
            response = handleImportCsv(db, request);
            break;
          case 'createAccount':
            response = handleCreateAccount(db, request);
            break;
          case 'createCategory':
            response = handleCreateCategory(db, request);
            break;
          case 'createParty':
            response = handleCreateParty(db, request);
            break;
          case 'setDefaultCategory':
            response = handleSetDefaultCategory(db, request);
            break;
          case 'updateCategoryName':
            response = handleUpdateCategoryName(db, request);
            break;
          case 'removeCategory':
            response = handleRemoveCategory(db, request);
            break;
          case 'removeParty':
            response = handleRemoveParty(db, request);
            break;
          case 'updateParty':
            response = handleUpdateParty(db, request);
            break;
          case 'resetData':
            response = handleResetData(db, request);
            break;
          case 'updateAccount':
            response = handleUpdateAccount(db, request);
            break;
          case 'mergeParties':
            response = handleMergeParties(db, request);
            break;
          case 'splitParty':
            response = handleSplitParty(db, request);
            break;
          default: {
            const neverRequest: never = request;
            throw new Error(`Unsupported request: ${String(neverRequest)}`);
          }
        }

        self.postMessage(response);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        const response: DatabaseResponse = {
          id: request.id,
          type: 'error',
          message,
        };
        self.postMessage(response);
      }
    };

    const readyResponse: DatabaseResponse = {
      type: 'ready',
      sqliteVersion: db.selectValue('select sqlite_version()') as string,
      schemaVersion,
    };
    self.postMessage(readyResponse);
  })
  .catch((error: unknown): void => {
    const message = error instanceof Error ? error.message : String(error);
    postFatal(message);
  });
