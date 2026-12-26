/**
 * Worker request/response unions. Inputs: none. Outputs: the typed message
 * shapes both threads compile against. Snapshot file bytes travel as
 * transferable ArrayBuffers; every request carries an id its response echoes.
 */

import type {
  Account,
  CreateAccountInput,
  UpdateAccountInput,
  Party,
  CreatePartyInput,
  UpdatePartyInput,
  SplitPartyInput,
  Category,
  CreateCategoryInput,
  UpdateCategoryNameInput,
  CreateTransactionInput,
  UpdateTransactionInput,
  TransactionSummary,
  ExportData,
  CsvImportResult,
} from './types';
import type { CsvRow } from '../core/csv';
import type { SnapshotCommand, SnapshotResponse } from './protocolSnapshot';

export type { SnapshotCommand, SnapshotResponse } from './protocolSnapshot';

export type DatabaseCommand =
  | { type: 'getAccounts' }
  | {
      type: 'createAccount';
      input: CreateAccountInput;
    }
  | {
      type: 'updateAccount';
      input: UpdateAccountInput;
    }
  | { type: 'resetData' }
  | { type: 'getParties' }
  | {
      type: 'createParty';
      input: CreatePartyInput;
    }
  | { type: 'removeParty'; partyId: string }
  | {
      type: 'updateParty';
      partyId: string;
      input: UpdatePartyInput;
    }
  | { type: 'mergeParties'; keepId: string; removeIds: string[] }
  | { type: 'splitParty'; input: SplitPartyInput }
  | { type: 'getCategories' }
  | {
      type: 'createCategory';
      input: CreateCategoryInput;
    }
  | { type: 'removeCategory'; categoryId: string }
  | {
      type: 'updateCategoryName';
      categoryId: string;
      input: UpdateCategoryNameInput;
    }
  | { type: 'setDefaultCategory'; categoryId: string }
  | { type: 'getTransactions' }
  | { type: 'createTransaction'; input: CreateTransactionInput }
  | { type: 'updateTransaction'; input: UpdateTransactionInput }
  | { type: 'getExportData' }
  | { type: 'applyImport'; data: ExportData }
  | {
      type: 'importCsv';
      mode: 'replace' | 'merge';
      rows: CsvRow[];
    }
  | SnapshotCommand;

export type DatabaseRequest = DatabaseCommand & { id: number };

export type DatabaseResponse =
  | {
      type: 'ready';
      sqliteVersion: string;
      schemaVersion: number;
    }
  | {
      type: 'fatal';
      message: string;
    }
  | {
      type: 'accounts';
      id: number;
      accounts: Account[];
    }
  | {
      type: 'accountCreated';
      id: number;
      account: Account;
    }
  | {
      type: 'error';
      id: number;
      message: string;
    }
  | {
      type: 'accountUpdated';
      id: number;
      account: Account;
    }
  | {
      type: 'resetCompleted';
      id: number;
    }
  | {
      type: 'parties';
      id: number;
      parties: Party[];
    }
  | {
      type: 'partyCreated';
      id: number;
      party: Party;
    }
  | {
      type: 'partyRemoved';
      id: number;
    }
  | {
      type: 'partyUpdated';
      id: number;
      party: Party;
    }
  | {
      type: 'partiesMerged';
      id: number;
    }
  | {
      type: 'partySplit';
      id: number;
      party: Party;
    }
  | {
      type: 'categories';
      id: number;
      categories: Category[];
    }
  | {
      type: 'categoryCreated';
      id: number;
      category: Category;
    }
  | {
      type: 'categoryRemoved';
      id: number;
    }
  | {
      type: 'categoryUpdated';
      id: number;
      category: Category;
    }
  | {
      type: 'defaultCategoryChanged';
      id: number;
    }
  | {
      type: 'transactions';
      id: number;
      transactions: TransactionSummary[];
    }
  | {
      type: 'transactionCreated';
      id: number;
      transaction: TransactionSummary;
    }
  | {
      type: 'transactionUpdated';
      id: number;
      transaction: TransactionSummary;
    }
  | {
      type: 'exportData';
      id: number;
      data: ExportData;
    }
  | {
      type: 'importApplied';
      id: number;
    }
  | {
      type: 'csvImportResult';
      id: number;
      result: CsvImportResult;
    }
  | SnapshotResponse;
