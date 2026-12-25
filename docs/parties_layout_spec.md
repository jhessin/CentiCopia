# Parties view layout spec

## What it does

Rearranges the Parties view so the action cards are always in view and the
party list is a collapsible panel beside them, instead of pushing the "Merge or
split parties" card to the bottom of a long list.

Interpretation of the request: "on the felt" = **on the left**. On wide screens
(701px and up):

- **Left column:** Add Party, Edit Party (shown only while editing), and
  "Merge or split parties" cards, in that order.
- **Right column:** a collapsible "Parties" panel containing the Refresh
  button, party count, and party list. Open by default; click its heading to
  collapse or expand it.

On narrow screens (700px and below) the two columns stack with the action cards
first, then the collapsible parties list, so merge/split is never buried under
the list.

No behavior, wording, database, or form-field changes. All existing element IDs
stay the same so the UI modules keep working unchanged.

## File list (one job each)

- `public/pages/parties.html` — reorder the four panels into two column
  wrappers (`.parties-actions`, `.parties-directory`) and turn the Parties
  section into `<details id="party-list-panel" open>` with
  `<summary id="parties-title">Parties</summary>`; Refresh, `#party-count`, and
  `#party-list` stay inside its body.
- `src/styles/main.css` — give `#view-parties` a two-column grid on wide
  screens, style the collapsible summary like a panel heading (with the same
  ▸/▾ arrow used by `.nav-group`), and order the stacked columns on narrow
  screens.
- `src/ui/pageLoader.ts`, `public/sw.js` — bump `FRAGMENT_VERSION` and
  `CACHE_NAME` to `6` together, per the fragment-cache rule in
  `ARCHITECTURE.md`, so installed clients get the new markup.
- `tests/pageFiles.test.ts` — confirm the layout wrappers, the collapsible
  parties panel, `aria-labelledby` / `for` targets, and cache-version match
  still hold.
- `ARCHITECTURE.md`, `docs/sprint_log.md` — record the new layout decision and
  iteration entry.

## Data shapes

No database or TypeScript shape changes. DOM structure of `#view-parties`:

```
#view-parties.dashboard
  .parties-actions
    section.panel  (Add Party)
    section.panel#party-editor-panel [hidden]  (Edit Party)
    section.panel  (Merge or split parties)
  .parties-directory
    details.panel#party-list-panel [open]
      summary#parties-title  ("Parties")
      .party-list-body
        button#refresh-parties-button
        p#party-count
        ul#party-list.account-list
```

`<details>` is native HTML, so collapsing works without JS. The Refresh button
sits in the body rather than the summary so clicking it cannot accidentally
toggle the panel.

## New dependencies

None.
