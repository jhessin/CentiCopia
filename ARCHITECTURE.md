# CentiCopia Architecture

This is the map for reading the code. It is updated in the same change that
changes the structure, so it should be trusted over memory.

CentiCopia is local-first: accounts, parties, categories, and transactions live
in SQLite on the user's own device (OPFS), not in a cloud service. The browser
UI never writes SQL; it sends typed requests to a worker, which owns the
database.

## Data flow

```text
index.html (static shell: header, nav, dialog, footer)
  -> src/main.ts (mount public/pages/*.html fragments, then start setup)
  -> src/ui/setup.ts (bootstrap and cross-view wiring)
  -> src/ui/* (lit-html templates for dynamic lists, textContent for status)
  -> src/ui/state.ts (in-memory copies of DB data and selection/editing ids)
  -> src/db/client.ts + src/db/clientBase.ts (typed worker requests)
  -> src/db/sqlite.worker.ts (dispatch only)
  -> src/db/handlers/* and src/db/transactions.ts (SQL and validation)
  -> SQLite WASM (OPFS, on-device)
  -> DatabaseResponse -> state -> re-render
```

The worker request union in `src/db/protocol.ts` has **19 command types** (the
split spec says 17; that count was wrong, and the protocol itself was not
changed). Every request carries an id, and every response echoes it so the
client can resolve the matching promise. The worker posts one `ready` response
after schema initialization and a `fatal` response if startup fails.

Refresh pattern: mutate through `DatabaseClient`, re-fetch the entity list,
then re-render. There is no state library, cache, or server.

## Files and their jobs

Counts are line counts after the split; `.ts` files are kept near or under 200
lines. The two empty `.gitkeep` files are placeholders.

### Entry and UI

- `src/main.ts` (37) — entry point: register the service worker, load page
  fragments, and dynamically import `src/ui/setup.ts` once the DOM exists.
- `src/ui/pageLoader.ts` (42) — fetch the four `/pages/*.html` fragments and
  mount them into `#page-container` in nav order.
- `src/ui/setup.ts` (119) — bootstrap and cross-view wiring: create the client,
  initialize theme and menu, register view handles, set up the CSV screen, and
  load initial data.
- `src/ui/types.ts` (59) — `ViewDeps`, `ViewHandles`, and `UiActions` types; no
  runtime behavior. `setup.ts` fills one shared `views` object after setup so
  view modules never import each other.
- `src/ui/state.ts` (139) — shared data snapshot, selection/editing ids, and
  `setBusy` / `setStatus` / `runAction` / `setCsvBusy` helpers.
- `src/ui/dom.ts` (188) — typed lookups of the static elements in `index.html`
  and `public/pages/*.html`, grouped by panel.
- `src/ui/theme.ts` (42) — theme cookie, apply-on-load, and toggle wiring.
- `src/ui/views.ts` (49) — view-tab switching and the mobile menu toggle.
- `src/ui/helpers.ts` (41) — local date, typed-amount formatting, and account
  subtype labels.
- `src/ui/accounts.ts` (188) — account list cards, count, net worth, subtype
  guard, and `refreshAccounts`.
- `src/ui/accountNav.ts` (76) — grouped sidebar account buttons.
- `src/ui/accountDetail.ts` (169) — selected-account panel, account transaction
  list, `refreshTransactions`, and account selection.
- `src/ui/accountDetailRows.ts` (59) — pure signed-amount and running-total math
  for the account's newest-first transaction list.
- `src/ui/accountForm.ts` (121) — add-account submit, rename, hide/archive, and
  refresh actions.
- `src/ui/transactionForm.ts` (142) — add/edit transaction dialog and submit.
- `src/ui/transactionInput.ts` (108) — pure form validation that builds the DB
  input; unit tested without a DOM.
- `src/ui/transactionSelects.ts` (131) — option lists and field visibility for
  the transaction dialog.
- `src/ui/parties.ts` (198) — party list, editor panel, and CRUD actions.
- `src/ui/categories.ts` (199) — expense/income category lists, editor, default
  promotion, and removal.
- `src/ui/categoryNames.ts` (43) — shared near/exact name check for categories.
- `src/ui/backup.ts` (124) — JSON export download and preview-then-confirm
  import flow.
- `src/ui/backupPayload.ts` (101) — pure backup validation, preview text, and
  import/export envelope helpers; unit tested.
- `src/ui/reset.ts` (32) — reset-data flow with the typed verification phrase.
- `src/ui/csvImport.ts` (198) — CSV screen state, listeners, and preview/commit
  actions; delegates DOM lookups and result wording.
- `src/ui/csvDom.ts` (48) — typed lookups for the CSV screen's static controls.
- `src/ui/csvImportMessages.ts` (32) — pure CSV result sentences; unit tested.
- `src/ui/csvPreview.ts` (193) — CSV mapping controls, rename inputs, and row
  table. Uses `createElement` + `textContent` (no lit, no innerHTML), so CSV
  text cannot inject HTML.
- `src/styles/main.css` (575) — shared theme and responsive layout.
  Intentionally untouched by the split; it is pre-existing styling, not a
  JavaScript view file.

### Pure rules

- `src/core/money.ts` (33) — parse/format integer cents.
- `src/core/dates.ts` (9) — ISO date validation.
- `src/core/names.ts` (56) — trim/case rules, exact match, and near-match
  detection. This is the shared Party/Account/Category rule from AGENTS.md.
- `src/core/accounts.ts` (5), `src/core/categories.ts` (4) — account-name
  normalization and fixed default category IDs.
- `src/core/ledger.ts` (125) — balanced double-entry drafts and balance math.
- `src/core/csv.ts` (200) — map CSV columns (including an optional Balance
  column) to rows, normalize dates/amounts, and build duplicate keys.
- `src/core/csvParse.ts` (111) — split CSV text into cells, including quoted
  commas and newlines.

### Database boundary

- `src/db/types.ts` (163) — shared data shapes, including `CsvImportResult`.
- `src/db/protocol.ts` (170) — request/response unions; unchanged by the split.
- `src/db/client.ts` (178) — one typed method per command; the UI surface.
- `src/db/clientBase.ts` (77) — worker creation, request ids, and promise
  plumbing. Named `clientBase.ts` rather than the spec's `clientApi.ts` because
  the API methods stayed in `client.ts`.
- `src/db/sqlite.worker.ts` (137) — worker setup and a one-case-per-command
  dispatch table; no business logic.
- `src/db/init.ts` (65) — open OPFS, check schema, and migrate to
  `user_version = 8`; ordering is deliberate and preserved from the original.
- `src/db/queries.ts` (78) — shared SQL select constants and row reads.
- `src/db/transactions.ts` (191) — transaction validation, party/category
  resolution, and balanced entry insertion.
- `src/db/handlers/accounts.ts` (182) — account reads and writes.
- `src/db/handlers/parties.ts` (115) — party reads and writes.
- `src/db/handlers/categories.ts` (128) — category reads, defaults, and
  removal.
- `src/db/handlers/transactions.ts` (77) — transaction reads and writes.
- `src/db/handlers/export.ts` (79) — export data read.
- `src/db/handlers/import.ts` (121) — JSON backup apply.
- `src/db/handlers/csv.ts` (21) — CSV command adapter.
- `src/db/handlers/reset.ts` (36) — reset command.
- `src/db/csvImport.ts` (155) — apply CSV rows in one SQL transaction; replace
  or merge, skipping duplicates, then request opening balances for newly
  created accounts.
- `src/db/csvImportSupport.ts` (188) — resolve CSV names to IDs and build
  balanced ledger entries.
- `src/db/csvOpeningBalance.ts` (165) — derive an opening balance from a mapped
  Balance column and record its transaction; split out to keep
  `csvImportSupport.ts` near the 200-line cap.
- `src/db/account.mapper.ts` (64), `party.mapper.ts` (47),
  `category.mapper.ts` (30), `transaction.mapper.ts` (106) — validate and map
  raw SQL rows to app types.

### Storage and documents

- `index.html` (190) — static shell only: header, nav, `#page-container`,
  transaction dialog, and footer.
- `public/pages/accounts.html`, `parties.html`, `categories.html`,
  `import.html` — one HTML fragment per view, loaded by `pageLoader.ts`.
- `database/schema.sql` — tables, constraints, and seeded system records.
- `public/sw.js`, `public/manifest.webmanifest` — offline app shell; `sw.js`
  precaches all four page fragments (`centicopia-v4`).
- `docs/DESIGN.md`, `docs/ledger_rules.md` — product and ledger decisions.
- `docs/csv_import_spec.md` — CSV import spec, including Balance-column rules.
- `docs/pages_spec.md` — the approved spec for splitting `index.html` by page.
- `docs/split_spec.md` — the approved spec for the TypeScript split refactor.
- `docs/sprint_log.md` — what actually happened each iteration.

## Key decisions and why

1. **SQLite WASM in a worker with OPFS.** Data stays on the device, and SQL
   never runs on the main thread. SAHPool avoids COOP/COEP dependence in
   production hosting.
2. **The worker protocol is frozen.** Requests and responses keep their
   original shapes and ids; the split only moved code behind the dispatcher.
3. **lit-html for dynamic UI.** Lists and option sets are templates in
   `src/ui/*`. Interpolated values are escaped by default; `unsafeHTML` is
   forbidden. Static page structure stays in `index.html`.
4. **Small files, one job each.** Over-cap files were split again; small pure
   helpers (`transactionInput`, `backupPayload`, `csvImportMessages`,
   `categoryNames`) exist so wording and validation can be tested directly.
   The backup worker handler was split into export/import/reset instead of one
   `backup.ts` (which would have been 210 lines).
5. **Shared `views` object, filled by `main.ts`.** This avoids circular imports
   between view modules while keeping each view's public handles explicit in
   `types.ts`.
6. **Party terminology and name matching.** External money sources go to
   Parties. Exact names are reused; very similar names produce a warning. Reset
   requires typing `DELETE MY DATA`; export remains a separate, optional step.
7. **Plain language in user-facing text.** Confirmation and status messages say
   what will happen in words, not raw AND/OR or protocol names.
8. **No behavior, schema, or format changes.** `formatVersion`, `user_version`,
   export JSON shape, ledger rules, and all existing wording were preserved.
9. **Bank CSV sign and Balance rules.** Debit means money out and credit means
   money in, even if a credit cell carries a minus sign. An optional `balance`
   column gives the balance after each row; for accounts created by the import,
   `csvOpeningBalance.ts` derives the opening from the actually imported rows
   (including transfer legs) so the final balance matches the bank's newest
   Balance value. Existing accounts keep their opening balance on merge.
10. **Per-page HTML fragments, one shared app.** Each view's static markup
    lives in `public/pages/*.html` and is mounted before `setup.ts` wires the
    UI. This makes `index.html` small and each screen readable on its own
    without reloading the page or duplicating shared state and the SQLite
    worker. `dom.ts` looks up elements at import time, so `main.ts` loads the
    fragments before dynamically importing `setup.ts`.

## How to run

```powershell
npm install
npm run dev          # local dev server
npm test             # Vitest suite
npm test -- --run    # same suite, single run
npm run typecheck
npm run format       # Prettier write (run after changes)
npm run format:check
npm run build        # typecheck + production bundle
```

Deployment is Cloudflare Pages, auto-deployed from GitHub `main`. Merging to
`main` publishes the app.

## Known limitations / deliberate non-goals

- The split spec's "17 request types" count is inaccurate: `protocol.ts` has
  19 command types. No request/response shape changed.
- Browser verification was a headless Chrome/CDP smoke run, not a full manual
  click-through of every screen. It covered startup, account/party/category
  creation, account selection, transaction creation and detail list, import-tab
  controls, and reset cancellation. CSV import and export downloads were not
  exercised in the browser; their pure helpers and DB paths have unit tests.
- `src/ui/csvPreview.ts` is still hand-built DOM (safe `textContent`, no
  `unsafeHTML`). It was deliberately left as-is to protect CSV parsing behavior.
- `src/styles/main.css` is 575 lines; the ~200-line cap applies to TypeScript
  files, not stylesheets.
- Balance-column import was verified with pure unit tests, in-memory SQLite
  contract tests, and the local `example_data/AccountHistory.csv` sample; it
  was not exercised in a browser.
- The per-page HTML split was verified by the headless Chrome/CDP smoke run
  described above, including offline reload with the `centicopia-v4` cache.
- Per-page HTML files are mounted as fragments into one shell at startup, not
  separate URL documents; there is no page reload when switching sections.
  All four fragments are fetched in parallel before wiring so `dom.ts` can look
  up static elements once.
- Filter system, optional encryption, and other board cards remain unbuilt;
  this refactor did not add features.
