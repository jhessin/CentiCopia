# CentiCopia file-split spec — first vibe-coding task

**Status: DRAFT for Jim's approval (Dec 20, 2026). Spec only — no code
written, nothing pushed.** Per the AGENTS.md rules adopted Dec 20
(commit 4987501), this spec is Jim's one approval point. After approval,
the agent builds without per-step check-ins and returns a review packet.

**Deployment note:** CentiCopia is hosted on Cloudflare Pages
(centicopia.pages.dev), auto-deploying from GitHub `main`. The split
therefore lands on `main` only after Jim's file-by-file review — work
happens on a branch (or local commits held back) until he approves,
because merging to main is publishing.

## What the code looks like today (verified Dec 20, 2026)

Read from GitHub `jhessin/CentiCopia` main:

- `src/main.ts` — **1,479 lines** (48,323 bytes). The whole UI: theme
  handling, ~90 `getElement` DOM lookups, view-tab switching, account
  list/detail/nav rendering, transaction dialog + form, party and
  category CRUD UI, JSON export/import, reset, and `initializeApp`.
  Rendering is hand-built DOM (`createElement`, `textContent`,
  `makeActionButton`).
- `src/db/sqlite.worker.ts` — **1,113 lines** (36,106 bytes). SQL
  constants (`ACCOUNT_SELECT`, `TRANSACTION_SELECT`), transaction
  validation/insertion helpers, schema init/migration
  (`initializeDatabase`, `PRAGMA user_version = 8`, schema from
  `database/schema.sql`), and one giant `self.onmessage` switch
  (~750 lines) handling 17 request types: `getAccounts`, `getParties`,
  `getCategories`, `getExportData`, `getTransactions`, `applyImport`,
  `createTransaction`, `updateTransaction`, `importCsv`,
  `createAccount`, `createCategory`, `createParty`,
  `setDefaultCategory`, `updateCategoryName`, `removeCategory`,
  `removeParty`, `updateParty`, `resetData`, `updateAccount`.
- Also over the cap: `src/db/client.ts` — 329 lines (the main-thread
  `DatabaseClient` that posts those messages).
- Already fitting: `src/core/*` (accounts, categories, csv, csvParse,
  dates, ledger, money, names), `src/db/*.mapper.ts`, `protocol.ts`,
  `types.ts`, `csvImport.ts`, `csvImportSupport.ts`. Note `src/ui/` is
  no longer empty: `csvImport.ts` (7,023 B) and `csvPreview.ts`
  (6,532 B) live there — both roughly at/over the cap by size; exact
  line counts to confirm in step 0.
- No `ARCHITECTURE.md` yet. Only runtime dependency:
  `@sqlite.org/sqlite-wasm`. Tooling: Vite, TypeScript, Vitest,
  Prettier (`npm run format`).

## 1. Goal and non-goals

**Goal:** every source file ≤ ~200 lines, one job per file, with the
comment standard applied, so Jim can review the whole app file by file
and every future feature starts from a codebase where the cap is real.

**Non-goals (hard):**

- No behavior changes. Same screens, same flows, same wording.
- No feature additions, no visual redesign, no CSS changes beyond
  what a moved element strictly requires (ideally none).
- No data or schema changes: `database/schema.sql`, `user_version`,
  OPFS storage, export/import format (`formatVersion`) all untouched.
- No protocol changes: the 17 `DatabaseRequest` types and their
  responses stay byte-for-byte the same shapes.
- Domain rules untouched (Party terminology, name matching, local-data
  security, plain-language filters).

## 2. Proposed file list

Line estimates are targets; if a file lands over ~200, it splits again
and the review packet says why. Existing fitting files stay put.

### UI — `src/main.ts` becomes bootstrap only

| File                        | One job                                                                                                                                                       | Est. lines |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `src/main.ts`               | Bootstrap: create `DatabaseClient`, init theme, wire views, call `initializeApp`                                                                              | ~60        |
| `src/ui/state.ts`           | Shared app state (`allAccounts`, `allParties`, `allCategories`, `allTransactions`, selection/editing ids, `busy`) + `setBusy`/`setStatus`/`runAction` helpers | ~150       |
| `src/ui/dom.ts`             | `getElement` helper + typed lookups of the static elements in `index.html`, grouped by panel                                                                  | ~180       |
| `src/ui/theme.ts`           | Theme cookie read/write, `applyTheme`, `initTheme`, toggle wiring                                                                                             | ~60        |
| `src/ui/views.ts`           | View-tab switching (`showView`), menu toggle                                                                                                                  | ~70        |
| `src/ui/accounts.ts`        | Account list + nav groups rendering (`renderAccounts`, `renderNavAccountGroups`, subtype labels)                                                              | ~190       |
| `src/ui/accountDetail.ts`   | Selected-account panel + its transaction list (`renderSelectedAccount`, `renderAccountTransactions`, `selectAccount`)                                         | ~150       |
| `src/ui/accountForm.ts`     | Add-account form submit, rename/archive/etc. actions (`changeAccount`, `renameAccount`), refresh                                                              | ~170       |
| `src/ui/transactionForm.ts` | Transaction dialog: open/edit, kind/party/category field syncing, select filling, submit                                                                      | ~200       |
| `src/ui/parties.ts`         | Party list, editor panel, add/edit/remove, name-availability check                                                                                            | ~190       |
| `src/ui/categories.ts`      | Category lists (expense/income), editor, default/remove, name check                                                                                           | ~180       |
| `src/ui/backup.ts`          | JSON export download + import file reading/confirm/apply                                                                                                      | ~180       |
| `src/ui/reset.ts`           | Reset-data flow with its verification step                                                                                                                    | ~60        |

Existing `src/ui/csvImport.ts` / `csvPreview.ts`: check line counts in
step 0; split only if over cap (likely `csvPreview` → preview table +
mapping controls), otherwise add header comments and leave.

### Database worker — `src/db/sqlite.worker.ts` becomes the switchboard

| File                              | One job                                                                                                                  | Est. lines |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------- |
| `src/db/sqlite.worker.ts`         | Worker entry: init, `onmessage` dispatch table routing each request type to its handler, error envelope                  | ~120       |
| `src/db/init.ts`                  | `initializeDatabase`: open OPFS DB, schema validity, migrations to `user_version = 8`                                    | ~180       |
| `src/db/queries.ts`               | Shared SQL constants (`ACCOUNT_SELECT`, `TRANSACTION_SELECT`) + row-to-summary reads                                     | ~120       |
| `src/db/transactions.ts`          | Transaction validation + insertion (`validateTransactionInput`, `insertTransaction`, entries, party/category resolution) | ~200       |
| `src/db/handlers/accounts.ts`     | `getAccounts`, `createAccount`, `updateAccount`                                                                          | ~190       |
| `src/db/handlers/parties.ts`      | `getParties`, `createParty`, `updateParty`, `removeParty`                                                                | ~150       |
| `src/db/handlers/categories.ts`   | `getCategories`, `createCategory`, `setDefaultCategory`, `updateCategoryName`, `removeCategory`                          | ~150       |
| `src/db/handlers/transactions.ts` | `getTransactions`, `createTransaction`, `updateTransaction`                                                              | ~120       |
| `src/db/handlers/backup.ts`       | `getExportData`, `applyImport`, `resetData`                                                                              | ~200       |
| `src/db/handlers/csv.ts`          | `importCsv` (delegates to existing `csvImport.ts`)                                                                       | ~40        |

### Client

`src/db/client.ts` (329 lines) splits into `client.ts` (connection,
request/response plumbing, ~150) + `clientApi.ts` (typed per-entity
methods, ~180) — or stays whole if Jim prefers a smaller task (see
questions). The public `DatabaseClient` surface the UI calls does not
change either way.

**Total: ~24 files touched/created** (13 UI, 10 worker, 1–2 client),
plus `ARCHITECTURE.md`.

## 3. lit-html adoption (the one new dependency)

- Add `lit-html` (~3.5 KB gzipped) as the second runtime dependency.
  No other new dependencies; no build-config changes (Vite handles it
  as-is).
- It enters only in `src/ui/*` render functions: hand-built
  `createElement`/`append` trees become `html\`...\``templates
rendered with`render(template, container)`. Event handlers attach
via `@click=${...}`in the template, replacing`addEventListener`
  on generated nodes.
- **Escaping:** lit-html escapes interpolated values by default. This
  is the safety property that matters here — party names, account
  names, category names, and transaction memos are user-entered and
  rendered into lists. Today `textContent` gives that safety; lit-html
  preserves it. Rule for the split: **no `unsafeHTML`, ever**, without
  Jim's explicit approval.
- Static page structure stays in `index.html`; lit-html renders the
  dynamic lists/panels into existing containers. No component
  framework, no shadow DOM, no custom elements — templates are plain
  functions of data, one view per file.

## 4. Data flow after the split (unchanged)

```
index.html (static shell)
  └─ src/main.ts (bootstrap)
       ├─ src/ui/* render functions ── lit-html ──▶ DOM containers
       ├─ src/ui/state.ts (in-memory copies: accounts/parties/…)
       └─ DatabaseClient (src/db/client.ts)
              │  postMessage: DatabaseRequest (17 types, unchanged)
              ▼
          sqlite.worker.ts (dispatch)
              ├─ handlers/* ──▶ SQL ──▶ SQLite WASM (OPFS, local)
              └─ postMessage: DatabaseResponse (unchanged)
```

Refresh pattern stays as-is: mutate via client → re-fetch entity list
→ re-render. No new state library, no caching layer.

## 5. Walking-skeleton order

Each step ends with the app runnable, `npm test` green, `npm run
format` run, and a commit. If tokens run out mid-task, whatever exists
still works and deploys.

0. **Baseline.** Confirm test suite green and app builds on current
   main; record exact line counts for `csvImport.ts`/`csvPreview.ts`/
   `client.ts`. Add `lit-html` dependency (no usage yet).
1. **Worker split first** (pure move, zero UI risk): extract
   `init.ts`, `queries.ts`, `transactions.ts`, then handlers one
   entity at a time, shrinking the switch to a dispatch table.
   Protocol untouched, so the UI cannot tell the difference.
2. **Client split** (if approved): plumbing vs. typed methods.
3. **UI scaffolding:** `state.ts`, `dom.ts`, `theme.ts`, `views.ts`
   extracted from `main.ts` mechanically (still hand-built DOM).
4. **One view converted to lit-html as the proof:** parties (smallest
   full CRUD loop). This proof step is for the agent to validate the
   pattern against tests + a manual run before repeating it; Jim
   reviews the whole result at the end, per the rules.
5. **Remaining views** one per commit: categories → accounts/nav →
   account detail → transaction form → account form → backup → reset.
6. **Comments pass** on touched files (see §7) — done as each file is
   created, not as a separate sweep, wherever possible.
7. **`ARCHITECTURE.md`** written from the final map (§6).
8. **Review packet** (§9). Nothing merges to `main` (i.e., nothing
   deploys to centicopia.pages.dev) until Jim approves after review.

## 6. ARCHITECTURE.md — first version outline

- What CentiCopia is; local-first principle; where data lives (OPFS).
- The map: every `src/` file, one line each (its job).
- Data flow diagram (as §4) + the 17-message protocol summary.
- Key decisions and why: SQLite WASM in a worker, lit-html templates,
  ~200-line cap, Party/name-matching rules (pointer to AGENTS.md).
- How to run, test, format, build, deploy (Cloudflare Pages from main).
- Known limitations / deliberate non-goals.

## 7. Comment standard applied

Per AGENTS.md §4, every created/touched file gets: a header comment
(job, inputs, outputs, dependencies); a comment on every function
(what, inputs/outputs, side effects); intent comments on non-obvious
blocks (e.g., why name matching trims/ignores case, why reset demands
verification, migration ordering in `init.ts`). No line-by-line
obvious comments. Comments explain the code as split — they must not
claim behavior the code doesn't have.

## 8. Risks, unknowns, questions for Jim

**Risks**

- _Silent behavior drift_ in a 1,479-line UI file: event wiring and
  busy-state handling are spread across the file; a missed listener
  won't fail typecheck. Mitigation: one view per commit, manual run
  after each, existing Vitest suite green throughout. Unknown: how
  much of the UI the current tests actually cover (core/db logic is
  the likely coverage; DOM rendering probably isn't) — step 0 reports
  this honestly.
- _Worker init ordering:_ migrations + schema validity checks are
  delicate; extraction must preserve exact order. Mitigation: pure
  move, no logic edits in step 1.
- _Estimate creep:_ `transactionForm.ts` and `handlers/backup.ts` are
  the likeliest to exceed 200 lines; both have natural second splits
  (select-filling; export vs. import) if needed.
- _Deploy risk_ is contained by the branch-until-review rule above.

**Questions for Jim**

1. Include the `client.ts` split (329 lines) in this task, or leave it
   as the one known over-cap file for a follow-up?
2. `src/ui/csvImport.ts` / `csvPreview.ts`: split if over cap, or
   header-comments-only this round?
3. Branch name / workflow: feature branch pushed to GitHub for review,
   or local-only until approved? (Either way, no merge to main —
   no deploy — before your review.)
4. Any view you want converted first because you use it most, instead
   of parties as the proof?

## 9. Review packet Jim receives at the end

1. Plain-language summary of what was split and confirmation that
   behavior, schema, protocol, and export format are unchanged.
2. Final file list, one line per file, with actual line counts —
   every file ≤ ~200 or named with the reason.
3. How to run it (`npm run dev`), test it (`npm test`), and what was
   actually verified (test results, build, manual checks per view) —
   including anything _not_ verified.
4. Decisions made without him, anything unfinished, known limitations.
5. The branch/commit range to read through, file by file. Anything he
   can't explain gets rewritten simpler or cut before merge; merge to
   main (and the Cloudflare Pages deploy it triggers) happens only on
   his word.
