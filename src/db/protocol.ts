import type {
  Account,
  CreateAccountInput,
  UpdateAccountInput,
  Party,
  CreatePartyInput,
  UpdatePartyInput,
  Category,
  CreateCategoryInput,
  UpdateCategoryNameInput,
} from './types';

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
  | { type: 'setDefaultCategory'; categoryId: string };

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
    };
