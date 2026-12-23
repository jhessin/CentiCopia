# CSV Import Completion Spec

## What this feature does

Turn the existing CSV screen from a preview-only tool into a real import tool:

- Parse CSV files with quoted fields, escaped quotes, and blank lines.
- Let the user map each CSV column to `date`, `amount`, `debit`, `credit`,
  `balance`, `account`, `transfer account`, `party`, `category`, `memo`, or
  `status`. Column guesses from common bank headings are starting defaults the
  user can change.
- Preview the first 20 parsed rows, including the transfer account.
- Import all rows into the existing ledger as expense, income, or transfer
  transactions.
- Support both modes:
  - **Replace**: remove user-created transactions, parties, categories, and
    accounts, then import the CSV rows. Protected system accounts and the two
    default categories remain.
  - **Merge**: reuse existing accounts, parties, and categories by exact name;
    create missing ones; import CSV rows without deleting current data.
- Skip possible duplicate transactions (same account, date, amount, and memo)
  and report the count. This is a warning, not silent data loss.
- Map CSV account names to existing accounts with the shared name-matching rule:
  exact names reuse; near names warn once with the suggested existing name;
  the user can confirm a renamed/new account.
- Require a real date and amount for every row. Reject rows that cannot be
  mapped instead of creating partial transactions.
- When a `Balance` column is mapped, derive an opening balance for accounts
  created during the import so the account's final balance matches the bank's
  running balance. Existing accounts are untouched.

## File list, with each file's one job

- `src/core/csv.ts` — pure column mapping, amount/date/status normalization,
  and duplicate-key construction.
- `src/core/csvParse.ts` — one job: split CSV text into string cells, including
  quoted commas and newlines. Split out because csv.ts was too large.
- `tests/csv.test.ts` — unit tests for parser and mapping rules.
- `tests/csvImport.test.ts` — database tests against in-memory SQLite.
- `src/ui/csvImport.ts` — one job: owns the CSV screen state and import actions.
- `src/ui/csvPreview.ts` — one job: renders CSV columns, mapping selects,
  rename inputs, and the parsed-rows table. Split out because the import
  controller was too large for one readable file.
- `src/main.ts` — removes the inline CSV block and delegates to `src/ui/csvImport.ts`.
- `index.html` — enables Merge mode, adds a plain-language description of
  transfer-account mapping, and adds a final **Import CSV** button.
- `src/db/client.ts` — adds thin typed client methods for CSV import commands.
- `src/db/protocol.ts` — adds typed request/response shapes for CSV import.
- `src/db/csvImport.ts` — one job: applies parsed CSV rows in one SQL
  transaction, skipping duplicates. This is separate because the worker file is
  already too large.
- `src/db/csvImportSupport.ts` — one job: resolves CSV names to account, party,
  and category IDs and builds ledger entries.
- `src/db/csvOpeningBalance.ts` — one job: derives an opening balance from a
  mapped Balance column and records its transaction. Split out because
  `csvImportSupport.ts` reached the ~200-line cap.
- `src/db/sqlite.worker.ts` — dispatches the CSV import command to
  `src/db/csvImport.ts`.
- `docs/ARCHITECTURE.md` — records the new files and CSV data flow.
- `docs/sprint_log.md` — records the work under the active iteration.

## Data shapes

```ts
type CsvColumn =
  | 'ignore'
  | 'date'
  | 'amount'
  | 'debit'
  | 'credit'
  | 'balance'
  | 'account'
  | 'transferAccount'
  | 'party'
  | 'category'
  | 'memo'
  | 'status';

interface CsvRow {
  date: string; // YYYY-MM-DD
  accountName: string;
  transferAccountName: string | null;
  partyName: string | null;
  categoryName: string | null;
  amountCents: number; // positive; sign comes from direction
  status: 'planned' | 'pending' | 'posted';
  memo: string | null;
  balanceCents: number | null; // optional running balance after this row
}
```

`amount` uses a leading `-` for money out and a positive value for money in.
`debit`/`credit` columns are an alternative: debit means money out, credit
means money in; parentheses mean negative. The column meaning wins over any
sign in the value. A row with both `account` and `transfer account` becomes a
transfer. A row with only `account` becomes expense (negative amount) or
income (positive amount).

`balance` is optional. It holds the bank's balance after that row's
transaction. For accounts created during the import, the opening balance is
`balance - cumulativeSignedChange` over the imported rows in chronological
order (including transfer legs). Chronological order is chosen by adjacent
balance agreement, with date order as a fallback, so same-day rows still work.
The opening transaction is dated at the earliest imported row. A zero opening
creates no entry, and accounts that already exist keep their existing opening.
Because skipped duplicates are not imported, the opening absorbs their net
effect so the final balance still matches the CSV's newest Balance value.

The worker receives already-parsed `CsvRow[]` plus the import mode and accepted
account renames. It never parses text or touches the DOM.

## Dependencies

No new runtime or test dependencies. This uses the existing Vitest setup,
`src/core/money.ts`, `src/core/dates.ts`, `src/core/names.ts`, and the current
SQLite worker protocol.

## Out of scope

- Editing individual parsed rows before import.
- Undo after import (users should export a backup first).
- Multi-currency CSV files.
