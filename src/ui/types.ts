/**
 * Shared UI types. Inputs: none. Outputs: interfaces used by main.ts and the
 * view modules. Dependencies: database client and typed DB records only.
 * This file contains no runtime behavior.
 */

import type { DatabaseClient } from '../db/client';
import type {
  Account,
  AccountSubtype,
  Category,
  CategoryKind,
  Party,
  TransactionSummary,
  UpdateAccountInput,
} from '../db/types';

/** Status line styles used by setStatus. */
export type StatusKind = 'success' | 'error' | 'neutral';

/** Busy/status coordination shared by every view. */
export interface UiActions {
  setBusy(value: boolean): void;
  setStatus(message: string, kind?: StatusKind): void;
  runAction(action: () => Promise<void>, successMessage: string): Promise<void>;
  setCsvBusy(reporter: (value: boolean) => void): void;
  onBusyChange(listener: (value: boolean) => void): void;
}

/** Cross-view calls; main.ts fills this object after every view is created. */
export interface ViewHandles {
  renderAccounts(accounts?: Account[]): void;
  refreshAccounts(): Promise<void>;
  isAccountSubtype(value: string): value is AccountSubtype;
  renderNavAccountGroups(): void;
  renderSelectedAccount(): void;
  renderAccountTransactions(): void;
  refreshTransactions(): Promise<void>;
  selectAccount(accountId: string): void;
  changeAccount(input: UpdateAccountInput, message: string): void;
  renameAccount(account: Account): void;
  openEditTransactionDialog(transaction: TransactionSummary): void;
  fillAccountSelects(): void;
  fillPartySelect(): void;
  fillCategorySelect(kind: CategoryKind): void;
  syncTransactionFields(): void;
  renderParties(parties?: Party[]): void;
  refreshParties(): Promise<void>;
  closePartyEditor(): void;
  renderCategories(categories?: Category[]): void;
  refreshCategories(): Promise<void>;
  closeCategoryEditor(): void;
}

/** Dependencies passed from main.ts into each view setup function. */
export interface ViewDeps {
  database: DatabaseClient;
  actions: UiActions;
  views: ViewHandles;
}
