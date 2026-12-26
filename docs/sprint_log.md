# CentiCopia — Sprint Log

The running record of CentiCopia's iterations. Planning lives on the
XP/Scrum board; this log is what actually happened, iteration by
iteration. One section per iteration: goal, dates, cards pulled in,
what finished, what carried over, and retro notes.

Seeded from the planning board on 2026-11-24.

---

## Iteration 1 — Build the Basic application ✅ Finished

- **Dates:** 2026-10-19 → 2026-10-23
- **Goal:** Build the Basic application.

### Finished

- **Data stored completely locally** (3 pts) — all data lives on the
  user's device, under their control, not in the cloud. This is the
  foundation every other card builds on.
- **Create accounts of different types with starting amounts**
  (8 pts) — Checking, Savings, Credit Card, Gift Card, Loan, etc.

### Notes

- Dependency chain established on the board: local storage is the
  root; Accounts, Categories, and Parties build on it.

---

## Week 2 — Should be able to add transactions ✅ Finished

- **Dates:** 2026-11-26 → 2026-11-28 (finished ahead of schedule;
  originally planned 2026-11-30 → 2026-12-05)
- **Goal:** Should be able to add transactions.

### Finished

- **Name matching** (5 pts) — shared duplicate / near-match checking
  for Parties, Accounts, and Categories. The account form blocks exact
  duplicates and warns on near matches.
- **Reset the app's data** (2 pts) — in-app button with typed verification;
  backup/export offered but optional.
- **Offline use** (8 pts) — installable PWA with a hand-written service
  worker and build-time precache; verified on iPhone Safari 17+ from
  `https://centicopia.pages.dev/`, including offline reload. Storage
  uses SQLite's OPFS SAHPool VFS, so it does not depend on COOP/COEP.

### Retro

(to fill in)

---

## Iteration 3 🔄 Active

- **Dates:** not set yet
- **Goal:** not set yet

### Pulled in

- **Parties** (8 pts) — add and remove parties: where money comes from
  or goes to. Only a unique name is required, so a party can be added
  on the fly; the shared name-matching rule applies.
- **Categories** (8 pts) — categorize spending; every transaction
  starts in the default category, and users can add and remove their
  own categories. Category names use the shared name-matching rule.

### Finished

- **Parties** (8 pts) — add and remove parties with a unique name;
  phone, email, and a five-part address (line 1, line 2, city,
  state, ZIP) are optional. Uses the shared name-matching rule and
  its own view behind the responsive menu.
- **Party address migration** — existing single-value addresses were
  copied into Address Line 1 before the old column was dropped.
- **Categories** (8 pts) — add, rename, and remove expense and income
  categories in separate lists. Each kind has one movable default;
  promote a new default before removing "Uncategorized". Names use
  the shared matching rule, checked per kind, and Reset restores
  both defaults.
- **CSV import** — the CSV screen now parses quoted files, maps columns,
  previews rows, and imports them in Replace or Merge mode. Accounts,
  parties, and categories are reused by exact name; possible duplicates
  are skipped and reported. Parsing and in-memory SQLite tests are green.
- **Transfer account mapping for CSV** — a "Transfer account" column can be
  mapped in the CSV screen. Rows with both an account and a transfer account
  are imported as ledger transfers, and the destination appears in the preview.

### Still ahead (in dependency order)

- **Add a transaction** (3 pts) — depends on Accounts ✅, local
  storage ✅, Parties ✅, and Categories ✅.
- **Transfer between accounts** (5 pts), **Filter system** (8 pts),
  **Regular giving subtracted from tithe** (3 pts),
  **Export / save / sync data** (5 pts),
  **Optional extra data protection** (5 pts).

### Notes

- Planned final navigation: a persistent left navbar replaces the
  section buttons. "Add Account" sits at the top, followed by an
  expandable section for each account type that has accounts; each
  account opens a transaction page filtered to it. A divider
  separates the management links below.

```text
Add Account
---
>Checking
|>Main
|>Business
>Savings
|>Primary
|>Retirement
---
Manage Parties
Manage Categories
Settings
Import/Export
```

### Retro

(to fill in at the end of the iteration)

---

## Refactor — file split on a review branch ✅ Built, awaiting review

- **Dates:** 2026-12-20 → 2026-12-21
- **Goal:** carry out the approved `docs/split_spec.md`: bring every
  TypeScript file near or under ~200 lines, give each file one job, and adopt
  lit-html for dynamic UI without changing behavior.

### Pulled in

- **Approved file-split spec** — the single approval point. No new planning
  cards were pulled from the board; this was internal code health.

### Finished

- Worker split: `sqlite.worker.ts` is now a dispatcher; SQL moved into
  `init.ts`, `queries.ts`, `transactions.ts`, and `handlers/*`.
- Client split: `client.ts` keeps the typed API; `clientBase.ts` owns worker
  creation and request/response plumbing. The spec guessed `clientApi.ts`, but
  the API methods stayed in `client.ts`.
- UI split: `main.ts` is now 115 lines of bootstrap. Views, state, DOM lookups,
  theme, and tabs live in `src/ui/*` with shared `ViewDeps` / `ViewHandles`
  wiring filled by `main.ts`.
- lit-html adopted: parties (proof), categories, accounts, sidebar nav,
  selected-account transactions, and transaction selects. No `unsafeHTML`.
  Static forms and the CSV preview stayed as-is; CSV result wording and DOM
  lookups were extracted to keep `csvImport.ts` under the cap.
- Pure logic extracted and tested: transaction form validation, backup
  preview/import/export helpers, and CSV result wording.
- `ARCHITECTURE.md` rewritten from the final file map.

### Verification actually run

- `npm run typecheck`, `npm test -- --run` (**11 files / 64 tests**), and
  `npm run build` green after each commit.
- `npm run format` run after changes; the approved `docs/split_spec.md` was
  restored after Prettier touched it.
- Headless Chrome with CDP against `npm run dev`: startup reached
  "Local database connected." with `SQLite 3.54.1 | Schema 8`. A smoke pass
  created an account, party, category, and transaction; selected the account;
  saw the transaction in the detail list; opened the import tab; and cancelled
  reset. No page exceptions or console errors were reported. CSV file import
  and download were not exercised in the browser.
- The smoke run caught a real extraction bug: `refreshTransactions` was listed
  as a view handle but never implemented, so startup stopped after accounts,
  parties, and categories. It was restored in `accountDetail.ts` and rechecked.

### Carried over / notes

- Work is local on `refactor/split-ui-worker` (`031614e..HEAD`). Nothing was
  pushed or merged to `main`; Cloudflare Pages has not deployed this refactor.
- `src/styles/main.css` is 545 lines and was deliberately untouched.
- The spec says "17 request types"; the protocol actually has 19. No protocol
  shape changed, and `ARCHITECTURE.md` records the correct count.

### Retro

(to fill in after Jim's file-by-file review)

---

## CSV register and Balance-column import ✅ Built

- **Dates:** 2026-12-23
- **Goal:** make bank CSV exports import with correct signs, a banking-style
  transaction list, and an opening balance derived from the Balance column.

### Finished (committed on `main` as `e198643`)

- **CSV debit/credit signs** — Debit always means money out (`-`) and credit
  always means money in (`+`); column meaning wins over a signed value.
  Regression test covers `example_data/AccountHistory.csv`-style rows.
- **Banking-style transaction list** — account detail shows Date, Party,
  Amount, and Running total, newest first. Running totals are computed
  oldest-first and then reversed, with liability display handled by
  `toDisplayBalance`.
- **Local sample data** — `example_data/` is gitignored so Jim's real export
  stays on his device.

### Finished (uncommitted work in the working tree)

- **Balance-column opening balance** — the CSV screen guesses and shows an
  optional `balance` column; mapping it derives an opening balance for newly
  created accounts so the final balance matches the bank's running balance.
  Existing accounts keep their opening balance on merge; a zero opening adds
  no entry. Chronological order uses adjacent balance agreement with date
  order as a fallback, so same-day shuffled rows are handled.
- New `src/db/csvOpeningBalance.ts` keeps `csvImportSupport.ts` under the
  ~200-line cap; `docs/csv_import_spec.md` and `ARCHITECTURE.md` updated.

### Verification actually run

- `npm run format`, `npm run typecheck`, `npm test -- --run` (**14 files /
  79 tests**), and `npm run build` green.
- In-memory SQLite run on `example_data/AccountHistory.csv` (178 rows, 168
  imported, 10 duplicate rows skipped): final account balance `32881` cents
  matches the CSV's newest Balance `328.81`; opening was `369297` cents
  because the skipped duplicate rows' net effect is absorbed by the opening.
- Browser click-through of the new Balance mapping was not run.

### Carried over / notes

- Committed and pushed on `main` as `c8248ab` after the running-total follow-up.
- `src/styles/main.css` is 575 lines and still outside the TypeScript cap.

### Retro

(to fill in)

---

## Per-page HTML files ✅ Built

- **Dates:** 2026-12-23
- **Goal:** break apart `index.html` so each page is loaded from a separate
  file (Accounts, Manage Parties, Manage Categories, Import/Export).

### Finished

- Spec approved in `docs/pages_spec.md`: HTML fragments loaded into one shell
  rather than separate URL documents, preserving shared state and the SQLite
  worker.
- `index.html` reduced to the shell (header, nav, `#page-container`, transaction
  dialog, footer). The four `#view-*` sections moved verbatim into
  `public/pages/{accounts,parties,categories,import}.html`.
- `src/ui/pageLoader.ts` fetches and mounts the fragments; `src/main.ts` loads
  them before dynamically importing `src/ui/setup.ts` (the former
  `main.ts` wiring) because `dom.ts` looks up elements at import time.
- `public/sw.js` precaches the fragments under `centicopia-v4`.
- `tests/pageFiles.test.ts` guards fragment roots, unique IDs, label targets,
  and service-worker precaching.

### Verification actually run

- `npm run format`, `npm run typecheck`, `npm test -- --run` (**15 files /
  84 tests**), and `npm run build` green; `dist/pages/*.html` and the updated
  `dist/sw.js` confirmed.
- Headless Chrome/CDP smoke run on `npm run preview`: all four page fragments
  mounted, status reached `Local database connected.`, each nav tab showed
  exactly its own view, and there were no console errors. Offline reload after
  service-worker install also loaded all four cached fragments and connected
  to the local database.

### Retro

(to fill in)

---

## Party aliases, split, and merge ✅ Built

- **Dates:** 2026-12-24
- **Goal:** let a party collect alternate names so imports recognize old or
  renamed bank labels as the same party, and let the user group or separate
  those names later.

### Finished

- Spec approved in `docs/party_aliases_spec.md`, including two decisions from
  Jim: build split/merge in this iteration, and move matching historical
  transactions on split by recording the provenance name on each transaction.
- SQLite `user_version = 9` (`src/db/migration9.ts`): new `party_aliases` table
  with a case/space-insensitive unique index and `transactions.party_name` for
  the matched display name or alias. Fresh databases start at 9; existing v8
  databases migrate in place.
- Editing a party now includes an "Also known as (aliases)" editor. Renaming a
  party automatically keeps its old display name as an alias, and aliases are
  checked against all display names and aliases with the shared exact/near
  name-matching rule.
- CSV imports and manual transaction entry resolve both display names and
  aliases. Aliases travel in version-1 JSON backups; older backups still import.
- New "Merge or split parties" panel on the Parties page: merge moves all
  aliases and transactions into the kept party and turns the removed display
  name into an alias; split picks aliases and moves them plus transactions
  whose recorded provenance matches, into a new party. Both ask for plain-language
  confirmation first.
- `ARCHITECTURE.md` updated with the new files, schema version, and decisions.
- Fixed a startup failure on installed clients (`Missing UI element:
#edit-party-alias-input`): bumped `public/sw.js` to `centicopia-v5`, made
  `/pages/*` network-first with cache fallback, added `FRAGMENT_VERSION` to the
  fragment fetch URL in `src/ui/pageLoader.ts`, and added a contract test that
  every static ID looked up by the UI exists in the shell or fragments.
- Reworked the Parties page layout (`docs/parties_layout_spec.md`): Add, Edit,
  and Merge/Split cards stay in a left action column; the party list moved to a
  collapsible right-side `<details>` panel (open by default). Bumped fragment
  cache to `centicopia-v6` / `v=6` for the markup change.

### Verification actually run

- `npm run format`, `npm run typecheck`, `npm test -- --run` (**19 files /
  101 tests**), and `npm run build` green.
- In-memory SQLite contract tests cover alias resolution, rename auto-alias,
  global uniqueness, alias deletion, backup round-trip, v8 → v9 migration,
  merge, split (including provenance-matched transactions), and invalid
  requests. Pure input-parser and confirmation-message tests are green.
- Headless Chrome/CDP click-through against `npm run preview`: added a party,
  added an alias in the editor, saved it, merged a second party into the first,
  then split an alias off into a new party; status reached `Schema 9` with no
  console errors.

### Carried over / notes

- Committed as `0039d89` (aliases/merge/split) and `75440b7` (account name
  layout); later uncommitted iterations are recorded below. Pushing `main`
  deploys to Cloudflare Pages.
- JSON backups keep `formatVersion = 1` and do not store transaction
  provenance, so splits after a backup restore leave historical transactions
  with the original party.
- CSV import after aliases was verified by in-memory SQLite tests, not a
  browser file upload.

### Retro

(to fill in)

---

## Merge UX polish: one-click keep, multi-merge, fuzzy search ✅ Built

- **Dates:** 2026-12-25
- **Goal:** make it faster to merge several parties from a long list.

### Finished

- Party rows put Edit / Merge / Remove on their own line. A row's `Merge`
  button sets **Keep this party** and scrolls to the merge form.
- Merge now accepts several parties to merge into the kept party
  (`mergeParties(keepId, removeIds)` runs atomically in one DB transaction),
  instead of one removed party at a time.
- Added a "Find parties to merge" fuzzy search field above the merge checkbox
  list (`src/core/fuzzy.ts`: ordered character subsequence, case-insensitive).
  Checks made before filtering stay selected while hidden, and the hint says
  how many selected parties the search is hiding. The field is disabled while
  the app is busy.
- Split the over-cap merge/split form module into `partyMergeSplitState.ts`
  (selection sets) and `partyMergeSplitSubmit.ts` (confirm/submit handlers) so
  every `.ts` file stays near or under 200 lines.
- Bumped `FRAGMENT_VERSION` and `CACHE_NAME` together to `8` for the new
  search field markup. `ARCHITECTURE.md` updated in the same change.

### Verification actually run

- `npm run format`, `npm run typecheck`, `npm test -- --run` (**20 files /
  109 tests**), and `npm run build` green.
- Headless Chrome/CDP click-through against `npm run preview`: created three
  parties, filtered with `ac` to `Acme Corp`, checked it, changed the search to
  `beta` and confirmed the hidden selection stayed selected, checked `Beta
Shop`, merged both into `Alpha Market`, and confirmed only the kept party
  remained with no runtime exceptions.

### Carried over / notes

- Still uncommitted in the working tree; nothing pushed. Pushing `main`
  deploys to Cloudflare Pages.

---

## Cloud sync Phase 0: quarantine + local database file ✅ Built (branch)

- **Dates:** 2026-12-26
- **Goal:** `docs/cloud_sync_spec.md` §10 Phase 0 — fix the startup
  data-loss bug and prove the SQLite snapshot file format before any cloud
  provider work. Spec approved by Jim Dec 26, 2026; built on branch
  `cloud-sync-phase-0`, not merged (merging `main` deploys).

### Finished

- Startup no longer deletes an invalid database. `src/db/init.ts`
  classifies the existing file (create-fresh / open / quarantine via pure
  `classifyStartup`); an invalid or unopenable database is copied aside in
  the SAHPool under a timestamped quarantine name — or left untouched in
  place when the pool refuses its bytes — and the app opens to a recovery
  screen (restore from database file, restore from JSON export, download
  the set-aside file, or typed-phrase start-fresh). Normal commands refuse
  plainly until recovery resolves.
- Worker snapshot commands (`exportSnapshot`, `validateSnapshot`,
  `restoreSnapshot`, `exportQuarantined`, `startFresh`): `VACUUM INTO` +
  `exportFile` out; validation is pure header checks (magic, truncation,
  newer schema) then temp-database `integrity_check` + schema check +
  preview counts; restore keeps one pre-restore copy in the pool, swaps via
  `importDb` with the identical main-path string, reopens, migrates, and
  rolls back on failure. Bytes move as transferable `ArrayBuffer`s.
- Import/Export page gains a Database file section: "Download database
  file (.sqlite3)" and preview-then-confirm "Restore from database file".
  `FRAGMENT_VERSION`/`CACHE_NAME` bumped together to `9`.
- No new dependencies. Files split to stay at/under ~200 lines
  (`protocolSnapshot.ts`, `clientSnapshot.ts`, `snapshotValidate.ts`,
  `snapshotDom.ts`).

### Verification actually run

- `npm install`, `npm run typecheck`, `npm test` (**22 files / 126 tests**,
  up from 20/109), `npm run build`, `npm run format`, tests re-run after
  format — all green (final numbers in the review packet).
- Preview server smoke check: index, import fragment (with snapshot
  controls), recovery panel, and service worker all served.
- NOT verified: real-browser OPFS behavior (snapshot round-trip, quarantine
  copy, restore swap). Vitest cannot run OPFS; pool API shapes were taken
  from the installed `@sqlite.org/sqlite-wasm` 3.54.1 type docs. Needs a
  browser click-through before merge.

### Carried over / notes

- Phase 1 (sync engine + Dropbox) not started; spec §12 questions
  (encryption default, auto-pull, retention, debounce, provider order, app
  registrations, hand-rolled OAuth) still await Jim's answers where they
  apply.
- Only the latest pre-restore copy is kept; old quarantines accumulate in
  the pool until site data is cleared.

### Retro

(to fill in)
