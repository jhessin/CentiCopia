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

The worker request union in `src/db/protocol.ts` has **26 command types** (19
from the split refactor, `mergeParties` and `splitParty` from aliases, and the
five snapshot/recovery commands from cloud-sync Phase 0). Every request
carries an id, and every response echoes it so the client can resolve the
matching promise. The worker posts one `ready` response after schema
initialization, a `recovery` response if the saved database was quarantined,
and a `fatal` response if startup itself fails. Snapshot file bytes move
between threads as transferable `ArrayBuffer`s, never copies.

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
- `src/ui/setup.ts` (135) — bootstrap and cross-view wiring: create the client,
  initialize theme and menu, register view handles, set up the CSV screen, and
  load initial data; on a `recovery` startup response it shows the recovery
  screen instead.
- `src/ui/types.ts` (60) — `ViewDeps`, `ViewHandles`, and `UiActions` types; no
  runtime behavior. `setup.ts` fills one shared `views` object after setup so
  view modules never import each other.
- `src/ui/state.ts` (157) — shared data snapshot, selection/editing ids, and
  `setBusy` / `setStatus` / `runAction` / `setCsvBusy` / `onBusyChange` helpers.
- `src/ui/getElement.ts` (10) — required static DOM element lookup with a clear
  error when markup is missing.
- `src/ui/dom.ts` (149) — typed lookups of static elements in `index.html` and
  `public/pages/*.html` outside the party page; re-exports `partyDom.ts`.
- `src/ui/partyDom.ts` (80) — typed lookups for the party editor, aliases, and
  merge/split controls, so `dom.ts` stays near the 200-line cap.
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
- `src/ui/parties.ts` (187) — party list, editor panel, and CRUD actions;
  submits the alias list with party edits.
- `src/ui/partyAliasEditor.ts` (114) — alias add/remove/render controls in the
  Edit Party form; returns the current alias list on save.
- `src/ui/partyNameCheck.ts` (46) — exact/near duplicate checks across display
  names and aliases, with plain-language prompts.
- `src/ui/partyMergeSplit.ts` (191) — merge/split form listeners, fuzzy search
  filtering, and button state; delegates submit handlers.
- `src/ui/partyMergeSplitOptions.ts` (137) — lit-html party selects, merge
  checkboxes (with search filter and plain-language hint), and alias checkboxes;
  no DB access.
- `src/ui/partyMergeSplitState.ts` (11) — the checked party ids and alias keys
  shared between form wiring and submit handlers.
- `src/ui/partyMergeSplitSubmit.ts` (106) — merge/split confirmations, DB
  commands, and post-action view refreshes.
- `src/ui/partyMergeSplitMessages.ts` (32) — pure plain-language confirmation
  text for merge and split; unit tested.
- `src/ui/categories.ts` (199) — expense/income category lists, editor, default
  promotion, and removal.
- `src/ui/categoryNames.ts` (43) — shared near/exact name check for categories.
- `src/ui/backup.ts` (124) — JSON export download and preview-then-confirm
  import flow.
- `src/ui/snapshot.ts` (146) — database-file (.sqlite3) download and
  preview-then-confirm restore on the Import/Export page; also owns the
  shared byte-download helper.
- `src/ui/snapshotDom.ts` (75) — typed lookups for the database-file and
  recovery controls, split out like `csvDom.ts`.
- `src/ui/snapshotMessages.ts` (72) — pure plain-language wording for
  snapshot preview/confirm/download; unit tested.
- `src/ui/recovery.ts` (181) — startup recovery screen: restore from a
  database file or JSON export, download the set-aside file, or typed-phrase
  start-fresh; reloads the page after a successful recovery.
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
- `src/styles/main.css` (612) — shared theme and responsive layout, including
  alias editor and inline-input-row rules; stylesheets are outside the
  TypeScript line cap.

### Pure rules

- `src/core/money.ts` (33) — parse/format integer cents.
- `src/core/dates.ts` (9) — ISO date validation.
- `src/core/names.ts` (56) — trim/case rules, exact match, and near-match
  detection. This is the shared Party/Account/Category rule from AGENTS.md.
- `src/core/fuzzy.ts` (17) — ordered-subsequence text matcher for the
  merge-party search field; unit tested.
- `src/core/accounts.ts` (5), `src/core/categories.ts` (4) — account-name
  normalization and fixed default category IDs.
- `src/core/ledger.ts` (125) — balanced double-entry drafts and balance math.
- `src/core/partyAliases.ts` (39) — pure alias text parsing (commas/newlines,
  trim, length) and case-insensitive dedupe; unit tested.
- `src/core/csv.ts` (199) — map CSV columns (including an optional Balance
  column) to rows, normalize dates/amounts, and build duplicate keys.
- `src/core/csvParse.ts` (111) — split CSV text into cells, including quoted
  commas and newlines.

### Database boundary

- `src/db/types.ts` (199) — shared data shapes, including `CsvImportResult`,
  `Party.aliases`, `SplitPartyInput`, `SnapshotValidation`, and `RecoveryInfo`.
- `src/db/protocol.ts` (193) — request/response unions, including merge/split;
  folds in the snapshot variants from `protocolSnapshot.ts`.
- `src/db/protocolSnapshot.ts` (57) — snapshot/recovery command and response
  shapes, split out so neither protocol file crosses the line cap.
- `src/db/client.ts` (200) — one typed method per command; the UI surface.
- `src/db/clientSnapshot.ts` (92) — snapshot/recovery client methods;
  `DatabaseClient` extends it so the UI still sees one client.
- `src/db/clientBase.ts` (93) — worker creation, request ids, promise
  plumbing, and transferable-buffer sends. Named `clientBase.ts` rather than
  the spec's `clientApi.ts` because the API methods stayed in `client.ts`.
- `src/db/sqlite.worker.ts` (200) — worker setup and dispatch; snapshot and
  recovery commands run without an open database, normal commands refuse
  plainly during recovery.
- `src/db/context.ts` (55) — shared worker state (pool, open database or
  recovery state), pool file-name constants, and the fresh-database builder.
- `src/db/init.ts` (142) — open OPFS, classify startup (create/open/
  quarantine), migrate to `user_version = 9`, and quarantine — never delete —
  an invalid existing database.
- `src/db/schemaCheck.ts` (39) — the schema validity check shared by startup
  and snapshot validation.
- `src/db/snapshotCheck.ts` (129) — pure snapshot header checks (magic,
  truncation, newer schema), startup classification, and quarantine naming;
  unit tested without OPFS.
- `src/db/migration9.ts` (40) — v8 → v9 migration adding `party_aliases` and
  `transactions.party_name`; idempotent.
- `src/db/partyAliases.ts` (164) — resolve a name against display names and
  aliases, read aliases, and validate/replace alias lists inside the worker.
- `src/db/queries.ts` (78) — shared SQL select constants and row reads.
- `src/db/transactions.ts` (191) — transaction validation, party/category
  resolution (including aliases), and balanced entry insertion.
- `src/db/handlers/accounts.ts` (182) — account reads and writes.
- `src/db/handlers/parties.ts` (167) — party reads and writes, alias
  reconciliation, and alias deletion on removal.
- `src/db/handlers/partyMergeSplit.ts` (167) — atomic `mergeParties` and
  `splitParty` SQL.
- `src/db/handlers/categories.ts` (128) — category reads, defaults, and
  removal.
- `src/db/handlers/transactions.ts` (77) — transaction reads and writes.
- `src/db/handlers/export.ts` (81) — export data read, including party aliases.
- `src/db/handlers/import.ts` (135) — JSON backup apply, restoring aliases.
- `src/db/handlers/csv.ts` (21) — CSV command adapter.
- `src/db/handlers/reset.ts` (37) — reset command.
- `src/db/handlers/snapshot.ts` (189) — snapshot export (`VACUUM INTO`),
  restore (validate, keep pre-restore copy, swap file, reopen, migrate, roll
  back on failure), quarantined-file download, and start-fresh.
- `src/db/handlers/snapshotValidate.ts` (124) — candidate-file validation
  (header, integrity check, schema, preview counts) and the rule that an
  in-place quarantined file must be preserved before anything overwrites it.
- `src/db/csvImport.ts` (162) — apply CSV rows in one SQL transaction; replace
  or merge, skipping duplicates, then request opening balances for newly
  created accounts.
- `src/db/csvImportSupport.ts` (188) — resolve CSV names to IDs (including
  aliases) and build balanced ledger entries.
- `src/db/csvOpeningBalance.ts` (165) — derive an opening balance from a mapped
  Balance column and record its transaction; split out to keep
  `csvImportSupport.ts` near the 200-line cap.
- `src/db/account.mapper.ts` (64), `party.mapper.ts` (49),
  `category.mapper.ts` (30), `transaction.mapper.ts` (106) — validate and map
  raw SQL rows to app types.

### Storage and documents

- `index.html` (293) — static shell: header, nav, recovery panel,
  `#page-container`, transaction dialog, and footer.
- `public/pages/accounts.html`, `parties.html`, `categories.html`,
  `import.html` — one HTML fragment per view, loaded by `pageLoader.ts`.
- `database/schema.sql` (103) — tables, constraints, `party_aliases`,
  `transactions.party_name`, and seeded system records.
- `public/sw.js`, `public/manifest.webmanifest` — offline app shell; `sw.js`
  precaches all four page fragments (`centicopia-v9`) and fetches `/pages/*`
  network-first, since a stale cached fragment can lack IDs the UI expects.
- `docs/DESIGN.md`, `docs/ledger_rules.md` — product and ledger decisions.
- `docs/csv_import_spec.md` — CSV import spec, including Balance-column rules.
- `docs/party_aliases_spec.md` — approved spec for aliases, split, and merge.
- `docs/pages_spec.md` — the approved spec for splitting `index.html` by page.
- `docs/split_spec.md` — the approved spec for the TypeScript split refactor.
- `docs/sprint_log.md` — what actually happened each iteration.
- `docs/cloud_sync_spec.md` — approved cloud storage/sync spec; Phase 0
  (quarantine + local snapshot) is built, later phases add providers.

## Key decisions and why

1. **SQLite WASM in a worker with OPFS.** Data stays on the device, and SQL
   never runs on the main thread. SAHPool avoids COOP/COEP dependence in
   production hosting.
2. **The worker protocol is additive.** The split refactor kept all original
   request/response shapes and ids; aliases added `mergeParties` and
   `splitParty` with `partiesMerged` / `partySplit` responses and one optional
   `aliases` field on `UpdatePartyInput`.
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
8. **Backward-compatible storage evolution.** The file-split refactor preserved
   `formatVersion`, `user_version`, export JSON, ledger rules, and wording.
   Aliases bumped SQLite `user_version` from 8 to 9 via `migration9.ts` while
   keeping backup `formatVersion = 1`; older backups import with no aliases.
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

11. **Quarantine, never delete.** An existing database that fails startup
    checks is copied aside in the SAHPool under a timestamped name (or left
    untouched in place if the pool refuses its bytes) and the app opens to a
    recovery screen. Restores validate first, keep one pre-restore copy in
    the pool, and roll back if the swapped file fails. The main database
    path string is identical for opening and `importDb`, because SAHPool
    stores the name it is given. See `docs/cloud_sync_spec.md` §4.
12. **Party aliases, provenance, merge, and split.** An exact match against a
    display name or alias reuses the same party in CSV and manual entry, so a
    renamed party absorbs old bank labels. Renaming automatically keeps the old
    display name as an alias. Each transaction stores `party_name`, the
    canonical display name or alias that matched, so a split can move the
    historical transactions belonging to selected aliases. Merging moves all
    aliases and transactions into the kept party and keeps the removed display
    name as an alias. OPFS connections run with foreign keys off, so the
    handlers delete alias rows explicitly before deleting a party; `reset`,
    backup import, and CSV replace also clear aliases.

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

- The split spec's "17 request types" count is inaccurate: `protocol.ts` had 19
  command types before aliases, 21 after, and 26 after cloud-sync Phase 0.
- Snapshot export/validate/restore and the quarantine path run against OPFS
  in the worker, so Vitest cannot exercise them; the pure header/startup
  checks and UI wording are unit tested, and the pool behavior follows the
  installed `@sqlite.org/sqlite-wasm` type documentation (`exportFile`,
  `importDb`, `unlink`, `reserveMinimumCapacity`). A real-browser
  click-through of download/restore/quarantine still needs to happen before
  this merges — it was not done in the Phase 0 build environment.
- Only the most recent pre-restore copy is kept in the pool; each restore
  replaces it. Quarantined files are kept until the user deletes browser
  site data; there is no in-app list of old quarantines yet.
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
  described above, including offline reload with the `centicopia-v4` cache
  (later bumped to `centicopia-v5` for alias markup, `centicopia-v6` for the
  parties layout split, `centicopia-v7` for row actions and multi-merge, and
  `centicopia-v8` for the merge search field).
- Per-page HTML files are mounted as fragments into one shell at startup, not
  separate URL documents; there is no page reload when switching sections.
  All four fragments are fetched in parallel with `?v=${FRAGMENT_VERSION}` before
  wiring so `dom.ts` can look up static elements once and a stale service-worker
  cache cannot serve old markup alongside new JS. `FRAGMENT_VERSION` and
  `CACHE_NAME` in `public/sw.js` must be bumped together whenever fragment
  markup changes.
- Parties view groups action cards (Add, Edit, Merge/Split) in a left column and
  keeps the party list in a collapsible right-side `<details>` panel, so
  merge/split stays reachable on long lists. Each party row's `Merge` button
  selects **Keep this party**, and the merge form supports checking several
  parties to merge into it at once (one atomic DB transaction). A fuzzy search
  field filters that checkbox list by ordered character subsequence; selections
  hidden by the search are kept and reported in the hint text.
- Transaction provenance (`transactions.party_name`) is not part of the version-1
  JSON backup format, so transactions restored from a backup have `NULL`
  provenance; splitting aliases after a backup restore leaves those historical
  transactions with the original party. Aliases themselves are preserved.
- Filter system, optional encryption, and other board cards remain unbuilt;
  this refactor did not add features.
