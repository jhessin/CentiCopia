# Spec: Party aliases, split, and merge

## What it does

A party has a display name plus a list of alternative names (aliases). Renaming
a party automatically keeps its old display name as an alias. Anywhere a party
name is resolved from text — CSV import or manual transaction entry — an exact
match against a display name **or** an alias reuses that party instead of
creating a new one, so older bank labels keep mapping to the same party.

Two new actions let the user reorganize parties:

- **Merge parties**: move all aliases and transactions of one party into
  another, then remove the merged-away party. Its old display name becomes an
  alias of the kept party.
- **Split party**: pick some of a party's aliases (including former display
  names kept as aliases) and move them, plus the transactions that originally
  matched those names, into a new party with a name of the user's choosing.

To make splits accurate, each transaction stores the normalized name/alias that
matched when it was created or imported (`transactions.party_name`). That
provenance survives later renames, merges, and splits. Aliases follow the shared
name rule: trim spaces, ignore case, reject blanks and names over 100
characters, and block exact conflicts with any display name or alias. Aliases
are unique across all parties so a name always resolves to one party.

## Data shapes

- `party_aliases` table:
  `party_id TEXT NOT NULL REFERENCES parties(id) ON DELETE CASCADE`,
  `name TEXT NOT NULL`, unique index on `lower(trim(name))`, index on `party_id`.
- `transactions.party_name TEXT` — nullable normalized name/alias that matched
  the party at creation/import; `NULL` for transfers and legacy rows. Indexed
  for split lookups.
- `Party.aliases: string[]` — sorted aliases returned by `getParties` and
  included in backup `ExportData.parties` (optional when reading older backups,
  which import with no aliases). `formatVersion` stays `1`.
- `UpdatePartyInput.aliases?: string[]` — the desired alias list when editing a
  party; the worker adds the previous display name on rename.
- New commands: `{ type: 'mergeParties'; keepId: string; removeId: string }` →
  `partiesMerged`; `{ type: 'splitParty'; input: SplitPartyInput }` →
  `partySplit` with the new `Party`, where `SplitPartyInput` has `partyId`,
  `newName`, and `aliases: string[]`.
- `state.editingPartyAliases: string[]` — in-memory alias list for the editor.
- No changes to Accounts, Categories, ledger rules, or existing handler
  response shapes.

## File list (each file's one job)

- `database/schema.sql` — add `party_aliases`, `transactions.party_name`, and
  their indexes for fresh databases.
- `src/db/migration9.ts` — SQL to add both to an existing v8 database
  (exported so tests can apply it directly).
- `src/db/init.ts` — apply migration 9 and set `user_version = 9` for existing
  databases; fresh databases start at 9.
- `src/db/types.ts` — add `aliases` to `Party`, optional `aliases` to
  `UpdatePartyInput`, and `SplitPartyInput`; `TransactionSummary` still displays
  the current name.
- `src/db/partyAliases.ts` — resolve a name against parties and aliases
  (returning the matched source name), read aliases, validate/replace a party's
  alias list, and block conflicting names.
- `src/db/protocol.ts`, `src/db/client.ts`, `src/db/sqlite.worker.ts` — add the
  two commands, typed client methods, and dispatch cases.
- `src/db/handlers/parties.ts` — return aliases with `getParties`, reconcile
  aliases (including old display name) on `updateParty`, block `createParty`
  when the name matches an existing alias, and delete aliases on `removeParty`.
- `src/db/handlers/partyMergeSplit.ts` — atomic `mergeParties` and `splitParty`
  SQL: move aliases and provenance-matched transactions, validate the new name.
- `src/db/handlers/export.ts`, `src/db/handlers/import.ts`,
  `src/db/handlers/reset.ts`, `src/db/csvImport.ts` — include aliases in backups
  and restore them (ignoring missing aliases in older backups); clear aliases
  on reset, backup replace, and CSV replace.
- `src/db/csvImportSupport.ts`, `src/db/transactions.ts` — resolve party names
  through `partyAliases.ts` and store `party_name` on inserted transactions.
- `src/core/partyAliases.ts` — pure parser/validator for alias text input
  (split commas/newlines, trim, dedupe case-insensitively, cap length).
- `public/pages/parties.html` — alias editor fields in Edit Party plus a
  "Merge or split parties" panel.
- `src/ui/getElement.ts`, `src/ui/dom.ts`, `src/ui/partyDom.ts` — required
  element lookup plus static DOM catalogs split by page.
- `src/ui/state.ts`, `src/ui/types.ts` — `editingPartyAliases` and an
  `onBusyChange` hook for extra controls.
- `src/ui/partyAliasEditor.ts`, `src/ui/partyNameCheck.ts` — alias add/remove
  wiring and exact/near name checks over display names and aliases.
- `src/ui/parties.ts` — open/reset/submit the alias editor with aliases.
- `src/ui/partyMergeSplit.ts`, `src/ui/partyMergeSplitOptions.ts`,
  `src/ui/partyMergeSplitMessages.ts` — merge/split form wiring, option
  rendering, and pure plain-language confirmation text.
- `src/ui/setup.ts` — call `setupPartyMergeSplit(deps)`.
- Tests: `tests/partyAliases.test.ts`, `tests/partyMergeSplit.test.ts`,
  `tests/partyAliasEditor.test.ts`, `tests/partyMergeSplitMessages.test.ts`.
- `ARCHITECTURE.md`, `docs/sprint_log.md` — updated map, decisions, and record.

## Dependencies

None added. Uses existing SQLite WASM, lit-html, Vitest, and shared name rules
in `src/core/names.ts`.
