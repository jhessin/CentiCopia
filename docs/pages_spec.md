# Spec: Split index.html into per-page files

## What it does

`index.html` becomes only the app shell: header, menu toggle, section nav, a
`<main id="page-container">` mount point, the transaction dialog, and footer.
The markup for each section — Accounts, Manage Parties, Manage Categories, and
Import/Export — moves into its own HTML file and is loaded from that file at
startup. Navigation, behavior, wording, styling, state, and the SQLite worker
protocol stay exactly as they are.

Approach: HTML fragments fetched from `/pages/*.html` and inserted into the
shell before the UI modules are wired. This keeps one shared in-memory state and
one database worker (no reload on tab switch), while giving each page a separate,
readable file. True separate URL documents (multi-page app with a reload per
page) would require splitting `dom.ts` and the cross-view `views` handles and
repeating the shared shell; that is not proposed here.

## File list (each file's one job)

- `index.html` — app shell only (~110 lines): head, header, menu/nav,
  `<main id="page-container">`, transaction dialog, footer, module script.
- `public/pages/accounts.html` — the `#view-accounts` div (Add Account form,
  Accounts panel, Account Detail panel).
- `public/pages/parties.html` — the `#view-parties` div (Add Party, Edit Party,
  Parties list).
- `public/pages/categories.html` — the `#view-categories` div (Add Category,
  Edit Category, Expense/Income lists).
- `public/pages/import.html` — the `#view-import` div (backup export/import and
  CSV import panels).
- `src/ui/pageLoader.ts` — fetch the four page fragments and insert them into
  `#page-container` in a fixed order; throw a clear error if a file is missing.
- `src/main.ts` — call `loadPages()` first, then dynamically import and wire the
  existing UI modules (required because `src/ui/dom.ts` looks up elements as
  soon as it is imported).
- `src/ui/dom.ts`, `src/ui/csvDom.ts` — comment updates only (elements now live
  in `index.html` and `public/pages/*.html`).
- `public/sw.js` — add the four `/pages/*.html` files to `APP_SHELL` and bump
  `CACHE_NAME` to `centicopia-v4` so offline startup has every page fragment.
- `tests/pageFiles.test.ts` — verify every fragment file exists, has its
  expected `#view-*` root id, and contains no duplicate ids across the shell
  and fragments.
- `ARCHITECTURE.md`, `docs/sprint_log.md` — update the file map, data flow, and
  iteration record.

## Data shapes

- `PageName = 'accounts' | 'parties' | 'categories' | 'import'`; the loader maps
  each name to `/pages/${name}.html`.
- Each fragment is one `<div id="view-${name}" class="dashboard" hidden>` with
  the exact markup previously inside that div in `index.html` (IDs, labels,
  `aria-labelledby`, and inline styles unchanged).
- No changes to DB types, `ViewDeps`, `ViewHandles`, `state`, or the worker
  protocol.

## Dependencies

None added. Uses browser `fetch`, Vite's existing `public/` copy behavior, and
the existing service worker + Vitest setup.
