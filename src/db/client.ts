/**
 * Typed database API methods. Input: command payloads. Output: typed domain
 * objects. Snapshot/recovery methods live in clientSnapshot.ts, which
 * this class extends; worker transport lives in clientBase.ts.
 */

import { DatabaseSnapshotClient } from './clientSnapshot';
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

export class DatabaseClient extends DatabaseSnapshotClient {
  public async getAccounts(): Promise<Account[]> {
    const response = await this.send({ type: 'getAccounts' });
    if (response.type !== 'accounts')
      throw new Error('Unexpected database response.');
    return response.accounts;
  }

  public async createAccount(input: CreateAccountInput): Promise<Account> {
    const response = await this.send({ type: 'createAccount', input });
    if (response.type !== 'accountCreated')
      throw new Error('Unexpected database response.');
    return response.account;
  }

  public async updateAccount(input: UpdateAccountInput): Promise<Account> {
    const response = await this.send({ type: 'updateAccount', input });
    if (response.type !== 'accountUpdated')
      throw new Error('Unexpected database response.');
    return response.account;
  }

  public async resetData(): Promise<void> {
    const response = await this.send({ type: 'resetData' });
    if (response.type !== 'resetCompleted')
      throw new Error('Unexpected database response.');
  }

  public async getParties(): Promise<Party[]> {
    const response = await this.send({ type: 'getParties' });
    if (response.type !== 'parties')
      throw new Error('Unexpected database response.');
    return response.parties;
  }

  public async createParty(input: CreatePartyInput): Promise<Party> {
    const response = await this.send({ type: 'createParty', input });
    if (response.type !== 'partyCreated')
      throw new Error('Unexpected database response.');
    return response.party;
  }

  public async updateParty(
    partyId: string,
    input: UpdatePartyInput,
  ): Promise<Party> {
    const response = await this.send({ type: 'updateParty', partyId, input });
    if (response.type !== 'partyUpdated')
      throw new Error('Unexpected database response.');
    return response.party;
  }

  public async removeParty(partyId: string): Promise<void> {
    const response = await this.send({ type: 'removeParty', partyId });
    if (response.type !== 'partyRemoved')
      throw new Error('Unexpected database response.');
  }

  public async mergeParties(
    keepId: string,
    removeIds: string[],
  ): Promise<void> {
    const response = await this.send({
      type: 'mergeParties',
      keepId,
      removeIds,
    });
    if (response.type !== 'partiesMerged')
      throw new Error('Unexpected database response.');
  }

  public async splitParty(input: SplitPartyInput): Promise<Party> {
    const response = await this.send({ type: 'splitParty', input });
    if (response.type !== 'partySplit')
      throw new Error('Unexpected database response.');
    return response.party;
  }

  public async getCategories(): Promise<Category[]> {
    const response = await this.send({ type: 'getCategories' });
    if (response.type !== 'categories')
      throw new Error('Unexpected database response.');
    return response.categories;
  }

  public async createCategory(input: CreateCategoryInput): Promise<Category> {
    const response = await this.send({ type: 'createCategory', input });
    if (response.type !== 'categoryCreated')
      throw new Error('Unexpected database response.');
    return response.category;
  }

  public async removeCategory(categoryId: string): Promise<void> {
    const response = await this.send({ type: 'removeCategory', categoryId });
    if (response.type !== 'categoryRemoved')
      throw new Error('Unexpected database response.');
  }

  public async updateCategoryName(
    categoryId: string,
    input: UpdateCategoryNameInput,
  ): Promise<Category> {
    const response = await this.send({
      type: 'updateCategoryName',
      categoryId,
      input,
    });
    if (response.type !== 'categoryUpdated')
      throw new Error('Unexpected database response.');
    return response.category;
  }

  public async setDefaultCategory(categoryId: string): Promise<void> {
    const response = await this.send({
      type: 'setDefaultCategory',
      categoryId,
    });
    if (response.type !== 'defaultCategoryChanged')
      throw new Error('Unexpected database response.');
  }

  public async getTransactions(): Promise<TransactionSummary[]> {
    const response = await this.send({ type: 'getTransactions' });
    if (response.type !== 'transactions')
      throw new Error('Unexpected database response.');
    return response.transactions;
  }

  public async getExportData(): Promise<ExportData> {
    const response = await this.send({ type: 'getExportData' });
    if (response.type !== 'exportData')
      throw new Error('Unexpected database response.');
    return response.data;
  }

  public async applyImport(data: ExportData): Promise<void> {
    const response = await this.send({ type: 'applyImport', data });
    if (response.type !== 'importApplied')
      throw new Error('Unexpected database response.');
  }

  /** Import parsed CSV rows; the worker writes everything in one transaction. */
  public async importCsv(
    mode: 'replace' | 'merge',
    rows: readonly CsvRow[],
  ): Promise<CsvImportResult> {
    const response = await this.send({
      type: 'importCsv',
      mode,
      rows: [...rows],
    });
    if (response.type !== 'csvImportResult')
      throw new Error('Unexpected database response.');
    return response.result;
  }

  public async createTransaction(
    input: CreateTransactionInput,
  ): Promise<TransactionSummary> {
    const response = await this.send({ type: 'createTransaction', input });
    if (response.type !== 'transactionCreated')
      throw new Error('Unexpected database response.');
    return response.transaction;
  }

  public async updateTransaction(
    input: UpdateTransactionInput,
  ): Promise<TransactionSummary> {
    const response = await this.send({ type: 'updateTransaction', input });
    if (response.type !== 'transactionUpdated')
      throw new Error('Unexpected database response.');
    return response.transaction;
  }
}
