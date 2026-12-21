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
