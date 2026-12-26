export type AccountType =
  'asset' | 'liability' | 'income' | 'expense' | 'equity';

export type AccountSubtype =
  | 'checking'
  | 'savings'
  | 'cash'
  | 'gift_card'
  | 'credit_card'
  | 'loan'
  | 'other';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  subtype: string;
  clearedBalanceCents: number;
  projectedBalanceCents: number;
  openingDate: string | null;
  isHidden: boolean;
  isArchived: boolean;
  createdAt: string;
}

export interface CreateAccountInput {
  name: string;
  subtype: AccountSubtype;
  openingBalanceCents: number;
  openingDate: string | null;
}

export interface UpdateAccountInput {
  id: string;
  name?: string;
  isHidden?: boolean;
  isArchived?: boolean;
}

export interface Party {
  id: string;
  name: string;
  aliases: string[];
  phone: string | null;
  email: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  createdAt: string;
}

export interface CreatePartyInput {
  name: string;
  phone?: string | null;
  email?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
}

export interface SplitPartyInput {
  partyId: string;
  newName: string;
  aliases: string[];
}

export interface UpdatePartyInput {
  name: string;
  aliases?: string[];
  phone?: string | null;
  email?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
}

export type CategoryKind = 'income' | 'expense';

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  isDefault: boolean;
}

export interface CreateCategoryInput {
  name: string;
  kind: CategoryKind;
}

export interface UpdateCategoryNameInput {
  name: string;
}

export type TransactionStatus = 'planned' | 'pending' | 'posted';

export type TransactionKind = 'expense' | 'income' | 'transfer';

interface TransactionDraft {
  occurredOn: string;
  amountCents: number;
  status: TransactionStatus;
  memo?: string | null;
}

interface ExpenseOrIncomeInput extends TransactionDraft {
  kind: 'expense' | 'income';
  accountId: string;
  partyName: string;
  categoryName?: string;
}

interface TransferInput extends TransactionDraft {
  kind: 'transfer';
  accountId: string;
  transferAccountId: string;
}
export type CreateTransactionInput = ExpenseOrIncomeInput | TransferInput;

export type UpdateTransactionInput = CreateTransactionInput & { id: string };

export interface TransactionSummary {
  id: string;
  accountId: string;
  transferAccountId: string | null;
  occurredOn: string;
  status: TransactionStatus;
  kind: TransactionKind;
  amountCents: number;
  accountName: string;
  transferAccountName: string | null;
  partyName: string | null;
  categoryName: string | null;
  memo: string | null;
}

export interface ExportEntry {
  accountId: string;
  amountCents: number;
  categoryId: string | null;
  budgetId: string;
}
export interface ExportTransaction {
  id: string;
  occurredOn: string;
  status: TransactionStatus;
  memo: string | null;
  partyId: string | null;
  entries: ExportEntry[];
}
export interface ExportData {
  formatVersion: number;
  accounts: Account[];
  parties: Party[];
  categories: Category[];
  transactions: ExportTransaction[];
}

export interface CsvImportResult {
  imported: number;
  skippedDuplicates: number;
  accountsCreated: number;
  partiesCreated: number;
  categoriesCreated: number;
}

/** Result of validating a candidate snapshot file before any restore. */
export interface SnapshotValidation {
  valid: boolean;
  /** Plain-language reason when valid is false. */
  reason?: string;
  /** PRAGMA user_version inside the file, when readable. */
  schemaVersion?: number;
  sizeBytes: number;
  /** Row counts for the restore preview, when the file could be opened. */
  accountCount?: number;
  transactionCount?: number;
}

/** What the UI needs to show the startup recovery screen. */
export interface RecoveryInfo {
  /** Plain-language explanation of what was found. */
  message: string;
  /** Pool file name holding the quarantined database bytes. */
  quarantineFileName: string;
  /**
   * True when the quarantined bytes could not be copied aside (the pool
   * refused them as not-a-database) and still sit at the main database path.
   * Restoring or starting fresh would overwrite them, so the UI must offer
   * the download first and the worker enforces that.
   */
  quarantinedInPlace: boolean;
}
