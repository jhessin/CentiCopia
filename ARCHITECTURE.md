# CentiCopia Architecture

This is the map for reading the code. It is updated in the same change that
changes the structure, so it should be trusted over memory.

## Data flow

```text
index.html (elements)
  -> src/main.ts (app wiring and non-CSV views)
  -> src/ui/csvImport.ts + src/ui/csvPreview.ts (CSV screen)
  -> src/db/client.ts (typed worker requests)
  -> src/db/sqlite.worker.ts (dispatch only)
  -> src/db/csvImport.ts (CSV writes) or sibling mappers
  -> SQLite / OPFS
```

The browser UI never writes SQL. The worker is the only SQL owner. Pure rules
(money, dates, names, ledger entries, CSV parsing) live in `src/core/` and are
unit tested without a browser.

## Files and their jobs

### Entry and UI

- `index.html` — all page sections, forms, buttons, and status regions.
- `src/main.ts` — wires accounts, parties, categories, transactions, import,
  export, theme, navigation, and initialization. CSV details are delegated.
- `src/ui/csvImport.ts` — owns CSV import state and actions; calls the core
  parser and the database client, then refreshes the app.
- `src/ui/csvPreview.ts` — renders the CSV column picks, rename inputs, and
  parsed-row table. Uses `textContent` so CSV text cannot inject HTML.
- `src/styles/main.css` — shared theme and responsive layout.

### Pure rules

- `src/core/money.ts` — parse/format integer cents.
- `src/core/dates.ts` — ISO date validation.
- `src/core/names.ts` — trim/case rules, exact match, and near-match detection.
- `src/core/accounts.ts` — account-name normalization.
- `src/core/categories.ts` — fixed default category IDs.
- `src/core/ledger.ts` — balanced double-entry drafts and balance math.
- `src/core/csv.ts` — map CSV columns to rows, normalize dates and amounts,
  and build duplicate keys.
- `src/core/csvParse.ts` — split CSV text into cells, including quoted commas
  and newlines.

### Database boundary

- `src/db/types.ts` — shared data shapes, including `CsvImportResult`.
- `src/db/protocol.ts` — discriminated unions for worker requests/responses.
- `src/db/client.ts` — one typed method per command, including `importCsv`.
- `src/db/sqlite.worker.ts` — opens SQLite/OPFS and dispatches commands.
- `src/db/csvImport.ts` — applies CSV rows in one SQL transaction. Replaces or
  merges and skips duplicates.
- `src/db/csvImportSupport.ts` — resolves CSV names to IDs and builds balanced
  ledger entries.
- `src/db/account.mapper.ts`, `party.mapper.ts`, `category.mapper.ts`,
  `transaction.mapper.ts` — validate and map raw SQL rows to app types.

### Storage and assets

- `database/schema.sql` — tables, constraints, and seeded system records.
- `public/sw.js`, `public/manifest.webmanifest` — offline app shell.
- `docs/DESIGN.md`, `docs/ledger_rules.md` — product and ledger decisions.
- `docs/csv_import_spec.md` — approved spec for the CSV feature.
- `docs/sprint_log.md` — what actually happened each iteration.

## Key decisions

1. **Integer cents only.** No floating-point money math.
2. **Positive = debit.** Expenses and transfers subtract from the user account;
   income adds to it.
3. **Categories, not income/expense accounts, are the user-facing side.** The
   system Income and Expenses accounts balance ordinary cashflow entries.
4. **Transfers are two entries between two real accounts.** No special table.
   CSV rows with a mapped transfer account become transfers.
5. **CSV import is review-then-commit.** The UI parses and shows rows first;
   the worker writes only after the user confirms.
6. **Replace keeps system records.** Protected accounts and the two default
   categories survive; user-created records are cleared before import.
7. **Merge reuses exact names.** Near matches are surfaced in the UI so the
   user can rename a CSV value before importing.
8. **Duplicates are skipped, never overwritten.** The key is account, date,
   amount, and memo; the status line reports the skipped count.
