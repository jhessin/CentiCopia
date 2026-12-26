# CentiCopia cloud storage / sync spec

**Status: APPROVED by Jim Dec 26, 2026. Phase 0 built on branch
`cloud-sync-phase-0` (quarantine + local snapshot; see
`docs/sprint_log.md`); Phases 1–5 not started.** Per AGENTS.md, this spec
was Jim's one approval point. Build in the phase order in §10, runnable
after every phase, and return a review packet each time. Work lands on a
branch until Jim reviews, because merging to `main` deploys to
centicopia.pages.dev. The §12 questions still apply to later phases.

**Jim's requirements (Dec 25, 2026), in his words, paraphrased only for
grammar:** add cloud storage/sync; support as many OAuth storage tools
as possible (Dropbox, Google Drive, etc.); store the database in its
own SQLite file; support connecting multiple backup solutions at once
for redundancy; if anything gets corrupted, fix it from the backed-up
data; work primarily with the local database, sync with the cloud
whenever online; storage connections live in their own menu item above
Import/Export.

## 1. Ground rules the design must respect

These come from what CentiCopia already is, verified in the repo
Dec 25, 2026 (main @ 9099d1b):

- **Local-first stays.** The OPFS SQLite database
  (`/centicopia.sqlite3`, SAHPool VFS, schema `user_version = 9`) is
  the working copy and the source of truth. The app must remain fully
  usable offline and with zero providers connected. Cloud copies are
  backups/sync targets, never a requirement.
- **Static site, no backend.** CentiCopia is hosted on Cloudflare
  Pages. There is no server to hold OAuth client secrets, proxy API
  calls, or store tokens. Every provider must therefore work from the
  browser as a *public client*: OAuth authorization-code flow with
  PKCE (no secret), or a token flow designed for browsers, plus an API
  that answers cross-origin browser requests (CORS). This one fact
  decides which providers are possible (§6) — it is not a preference.
- **Existing rules hold:** ~200-line files, one job each, explanatory
  comments, tests alongside, `ARCHITECTURE.md` updated in the same
  change, plain-language UI wording, dark-mode contrast, no new
  dependencies beyond what this spec names (§9: none proposed).
- **JSON export/import stays.** It is the human-readable, no-lock-in
  escape hatch. Cloud sync moves the raw SQLite file; Import/Export
  keeps doing what it does today.

## 2. The unit of sync: one immutable SQLite snapshot file

Sync never copies the live OPFS file while SQLite may be writing it —
that can produce a torn, corrupt copy. Instead the worker produces a
**snapshot**:

1. `VACUUM INTO '/sync-snapshot.sqlite3'` inside the worker. This
   writes a complete, consistent, compacted copy of the database to a
   new file in the SAHPool while the live database stays usable.
2. The pool's `exportFile()` reads that snapshot out as bytes
   (`Uint8Array`), transferred to the main thread.
3. The main thread computes SHA-256 over the bytes (WebCrypto),
   optionally encrypts (§7), and uploads.

A snapshot is an ordinary SQLite file: openable with standard tools,
restorable without CentiCopia. That satisfies "store the database in
its own sqlite file" literally — each backup *is* the database file,
not a proprietary container.

**Snapshots are immutable and never overwritten in place.** Every sync
that has changes uploads a *new* snapshot file named by its revision
id, then updates a small manifest last. The manifest update is the
commit point: a crash or dropped connection mid-upload leaves an
orphan snapshot file that nothing points at, never a half-written
"current" database. This is the main corruption defense, and it works
the same on every provider.

### Remote layout (inside each provider's app folder)

```
centicopia/
  manifest.json
  snapshots/
    <revisionId>.sqlite3        (or .sqlite3.enc when encrypted)
    <revisionId>.sqlite3
    ...
```

Where the provider gives the app its own folder (Dropbox app folder,
Google `appDataFolder`, OneDrive app folder), `centicopia/` sits
inside it and the app can see nothing else of the user's files. That
narrow permission is a requirement for a provider to be supported,
not a nice-to-have, wherever the provider offers it.

### The manifest

One JSON file per provider, small enough to fetch on every sync check:

```json
{
  "formatVersion": 1,
  "headRevisionId": "uuid-of-current-snapshot",
  "snapshots": [
    {
      "revisionId": "uuid",
      "parentRevisionId": "uuid-or-null",
      "deviceId": "uuid-of-device-that-made-it",
      "deviceLabel": "Rainbow (Chrome)",
      "createdAt": "2026-12-25T19:00:00Z",
      "schemaVersion": 9,
      "sizeBytes": 123456,
      "sha256": "hex-of-plaintext-snapshot",
      "encrypted": false,
      "fileName": "snapshots/<revisionId>.sqlite3"
    }
  ]
}
```

- `parentRevisionId` chains snapshots into a history. It is how a
  device tells "the cloud copy is simply newer than mine" (my last
  synced revision is an ancestor of the head) from "we both changed
  things" (divergence → conflict, §5). Timestamps alone cannot tell
  those apart, because device clocks lie.
- The manifest lists retained snapshots (§8), newest first. Restoring
  an older snapshot is picking an entry from this list.
- `sha256` is over the *plaintext* snapshot, so integrity can be
  verified after decryption, and so two providers holding the same
  revision can be compared without downloading either.

### Local sync state (not in the SQLite database)

Device id, per-provider connection info, tokens, last-synced revision
and hash, dirty flag, and last-sync status live in a separate
**IndexedDB** database (`centicopia-sync`). Deliberately *not* in the
SQLite file: restoring an old snapshot must not resurrect old tokens
or convince the app it has already synced things it hasn't, and the
uploaded database file must not carry credentials to the cloud.

## 3. When sync runs

The local database is primary; sync is opportunistic:

- **On app start** (if online): fetch each connected provider's
  manifest, decide pull/push/conflict per §5.
- **After a change:** successful mutating worker commands (create/
  update/remove/merge/import/reset…) mark the local state dirty.
  A debounce (proposed: 30 seconds after the last change) triggers a
  push, so a burst of edits uploads once.
- **On regaining connectivity** (`online` event) and **when the tab
  is hidden** (`visibilitychange`, best-effort) if dirty.
- **Manually:** a "Sync now" button per provider and one for all.

Push order is always: pull-check first (§5), then upload snapshot,
then update manifest, then record last-synced state locally. If the
local database has not changed since the last synced hash, no upload
happens — sync is a no-op check, not a re-upload.

**Multiple providers:** the same revision is pushed to every
connected provider. Providers are independent: one being down,
expired, or full never blocks the others; its card shows "pending"
and it retries with backoff. For pulling, the newest *valid* head
wins (§5); if providers disagree in a way that isn't a simple
ancestor relationship, that is a conflict to show the user, never
something to resolve silently.

## 4. Restore and corruption recovery

A downloaded snapshot is **never** swapped in on trust. Validation,
in the worker, before anything is replaced:

1. Size matches the manifest; SHA-256 matches (after decryption).
2. First 16 bytes are the SQLite magic header (`SQLite format 3\0`).
3. Opened as a temporary database: `PRAGMA integrity_check` returns
   `ok`, the schema passes the same validity checks `init.ts` uses,
   and `user_version` is not newer than this app build understands
   (an older schema is fine — migrations run after restore; a newer
   one means "update the app first," said in plain language).

Only then: keep a **pre-restore snapshot** of the current local
database (in OPFS, and uploaded as a normal snapshot first if online
and any provider is connected), close the database, replace the OPFS
file via the pool's `importDb()`, reopen, migrate, refresh all views.

**Startup corruption — a current bug this spec fixes first.**
Today `src/db/init.ts`, on finding an invalid schema, *deletes* the
database file and creates a fresh one. With real financial data that
is silent data loss, and it directly contradicts "if anything gets
corrupted we should be able to fix it with the backed up data."
Phase 0 (§10) changes this before any cloud code: an invalid or
unopenable local database is **quarantined** (renamed aside in the
pool, never deleted automatically) and the app opens to a recovery
screen offering, in plain language: restore from a connected storage
provider, restore from a snapshot/JSON file, download the quarantined
file for inspection, or — only after an explicit, strongly-worded
confirmation, like the existing reset flow — start fresh.

The same validation path serves manual restore: the Storage page
lists each provider's retained snapshots (date, device, size) with a
Restore button per snapshot, so "go back to Tuesday's copy" is a
normal, supported operation, not an emergency hack.

## 5. Conflicts: detect honestly, never merge silently

Whole-file sync cannot merge two devices' edits row by row. (The
schema has UUID ids, which helps a future merge, but most tables have
no `updated_at` and there are no deletion tombstones, so a correct
merge is not possible today. §11 lists it as a non-goal with the
schema work it would need.) So the rule is: **detect divergence,
keep both copies, let the user choose.**

Decision table on each sync check, per provider head vs. local state:

| Situation | Action |
|---|---|
| Local clean, head == last synced | Nothing. |
| Local dirty, head == last synced | Push new snapshot (parent = head). |
| Local clean, head is a descendant of last synced | Pull and restore head (validate first, §4). |
| Local dirty, head moved past last synced | **Conflict.** Upload local snapshot as a non-head snapshot so it is safe in the cloud, keep working locally, show conflict UI. |
| Local clean, head is *not* a descendant (another device restored an old snapshot, or a different database was connected) | **Conflict UI** — do not auto-restore over a clean-but-different local database without asking. |
| Provider empty (first connect) | Push current database as the first snapshot. |
| Local database empty/new, provider has a head | Offer restore during connect ("Found a CentiCopia database from <device>, <date>. Use it on this device?"). |

Conflict UI, plain language: "This device and <provider> both have
changes since the last sync. Nothing has been overwritten." Choices:
**Keep this device's copy** (push it as the new head; the other copy
remains in snapshot history), **Use the cloud copy** (restore it; this
device's copy remains in snapshot history), or **Decide later**
(banner stays, sync to that provider pauses, other providers keep
working). Because both copies are retained snapshots, either choice
is reversible from the restore list. That reversibility is what makes
whole-file sync acceptable.

One special case: **reset**. Resetting data locally then syncing
would push an empty database as the new head. The pre-reset snapshot
is in history so it is recoverable, but the sync after a reset must
say so explicitly ("This will replace the cloud copy with an empty
database. The previous copy stays in history.") and require
confirmation, reusing the reset flow's strong-verification pattern.

## 6. Providers: as many as a static site honestly can

A provider is supportable only if all four hold: (a) sign-in without
a client secret (PKCE or browser token flow), (b) API answers CORS
requests from centicopia.pages.dev, (c) a narrow app-folder-style
permission exists or the user explicitly accepts broader access, and
(d) upload/download of a binary file of a few MB works from `fetch`.
Each provider is an **adapter** behind one interface (§9), so adding
one later never touches the sync engine.

### Phase 1 — Dropbox (first, best fit)

- OAuth authorization code + PKCE, `token_access_type=offline`:
  short-lived access token + long-lived refresh token, no secret.
  This is the only major provider where a browser app gets durable,
  silent reconnection. That is why it goes first: it proves the
  whole engine end-to-end with the least auth friction.
- App-folder access type; scopes `files.metadata.read`,
  `files.content.read`, `files.content.write`, `account_info.read`.
- API v2 RPC + content endpoints support browser CORS. File metadata
  carries `rev` (usable for conditional manifest updates: only
  replace the manifest if its `rev` is still the one we read — a
  real guard against two devices racing) and a content hash.

### Phase 2 — Google Drive

- Google Identity Services token client in the browser; scope
  `https://www.googleapis.com/auth/drive.appdata` only — the hidden
  app-data folder, never the user's visible Drive. Non-sensitive
  scope, so Google verification stays light.
- **Known friction, stated plainly:** browser token flow issues
  ~1-hour access tokens and *no refresh token*. Silent renewal works
  while the user's Google session allows it; sometimes sync will sit
  at "needs sign-in" until the user clicks Connect again. The UI
  must treat that as a normal state, not an error. (The alternative,
  authorization-code flow, needs a server to exchange the code —
  ruled out by §1.)
- Drive API v3 `files.create`/`files.update` with multipart upload;
  file ids stored in local sync state; `appProperties` can mirror
  revision id/hash for cheap checks.

### Phase 3 — Microsoft OneDrive

- Authorization code + PKCE against Microsoft identity platform
  (SPA app registration), scope `Files.ReadWrite.AppFolder`
  (app folder under `Apps/CentiCopia`; note Microsoft labels this
  permission preview and personal-account oriented — verify against
  a personal account in the phase spike) plus `offline_access`.
- Microsoft Graph supports CORS for SPAs. Small-file upload is a
  single `PUT .../content`; download follows a redirect to a
  pre-authenticated URL (fetch follows it; the bearer token is not
  forwarded cross-origin, which is correct).
- **Known friction:** for SPAs, Microsoft expires refresh tokens
  after 24 hours, so expect a sign-in click roughly daily on days
  the app is used. Same "needs sign-in is a normal state" UI as
  Google.
- Proposed: hand-roll the PKCE flow with the shared helpers from
  Dropbox instead of adding MSAL as a dependency (MSAL is large;
  the flow itself is a redirect, a code exchange, and a refresh —
  each a small, testable file). Jim can overrule in review.

### Phase 4 — Bring-your-own-storage (no OAuth, still redundancy)

- **WebDAV / Nextcloud:** user enters server URL + app password.
  Works where the server sends CORS headers; many Nextcloud installs
  need admin configuration for that, so this is best-effort and the
  connect flow must test and say plainly if the server refuses
  browser access. Credentials stored only in local IndexedDB.
- **S3-compatible** (Cloudflare R2, Backblaze B2, Wasabi, MinIO):
  user enters endpoint, bucket, access key, secret key; requests
  signed with AWS Signature Version 4 in the browser (hand-rolled,
  testable against AWS's published test vectors); bucket CORS must
  allow the app origin — provide copy-paste CORS JSON in the UI.
  Power-user option; keys never leave the device except as
  signatures.

### Investigate later / not possible from a static site

- **Box, pCloud, Yandex Disk:** each needs a spike against the four
  tests above (secret-free sign-in is the usual failure). Add via
  the adapter interface if a spike passes; do not promise them now.
- **iCloud Drive:** no web API for third-party app data. Not
  possible. **Proton Drive / MEGA:** no suitable public API for
  this. Saying so in the UI's provider list ("not available to web
  apps") is better than silence if users ask.

### App registrations Jim must create (one-time, per provider)

Client IDs are public identifiers, not secrets; they live in
`src/sync/providerConfig.ts`. Redirect URIs: the production origin
(`https://centicopia.pages.dev/...`) plus `http://localhost:5173/...`
for development. Self-hosters substitute their own IDs; a provider
with no configured client ID simply doesn't appear in the UI.

1. Dropbox app (scoped access, app folder) in the Dropbox developer
   console.
2. Google Cloud project: enable Drive API, OAuth consent screen,
   web-application OAuth client with authorized JavaScript origins.
3. Microsoft Entra app registration (SPA platform, personal +
   organizational accounts as Jim prefers).

Exact click-by-click steps get written into `docs/` as each phase
starts, verified against the live consoles then — not guessed now.

## 7. Encryption: recommended, decided by Jim

An unencrypted snapshot in Dropbox/Google/Microsoft is readable by
that provider and by anyone who compromises the account. It is the
user's complete financial database. The design therefore includes
**optional passphrase encryption**, with the manifest carrying an
`encrypted` flag from day one so it can be turned on without a format
change:

- AES-256-GCM via WebCrypto (no dependency), key derived from the
  passphrase with PBKDF2-HMAC-SHA-256, 600,000 iterations, random
  per-snapshot salt and nonce stored in the manifest entry.
- Same passphrase for all providers (one secret to remember; the
  redundancy is about availability, and per-provider passphrases
  multiply the ways to lock yourself out).
- The passphrase/key never leaves the device and is never stored;
  it is asked once per session when sync needs it, held in memory
  only. A new device connecting to encrypted backups must enter it
  before restore.
- Plain-language warning at setup: "If you forget this passphrase,
  nobody — including CentiCopia — can recover the cloud copies. Your
  local database is not affected."
- Turning encryption on/off re-uploads the current head in the new
  form; old snapshots stay as they are and are labeled in the
  restore list.

**Question for Jim (§12):** encryption on-by-default-with-prompt at
first connect, or plain opt-in? Recommendation: prompt at first
connect with "Encrypt cloud copies (recommended)" pre-checked,
because retrofitting after plain copies exist leaves plain copies in
provider history.

## 8. Retention and pruning

- Keep the **last 10 snapshots** per provider (proposed; §12), plus
  always keep: the current head, the snapshot a conflict is waiting
  on, and any pre-restore/pre-reset snapshot until the next
  successful sync after it. Pruning deletes oldest-first beyond the
  limit, after a successful push, never before.
- A manual "Back up now" always creates a snapshot even if unchanged
  (that is what a user pressing it means).
- Disconnecting a provider offers two distinct choices, worded
  plainly: "Disconnect this device" (tokens forgotten here, cloud
  copies untouched) vs. "Disconnect and delete cloud copies"
  (strong confirmation; deletes manifest + snapshots). Never blur
  the two.

## 9. Code shape

No new runtime dependencies proposed. OAuth PKCE, SigV4, crypto, and
IndexedDB access are each small enough to hand-roll with tests, and
keeping the dependency count at two (`@sqlite.org/sqlite-wasm`,
`lit-html`) is worth real money in reviewability. If a phase proves
otherwise, stop and ask, per AGENTS.md.

### Worker / protocol additions (`src/db/`)

| File | One job |
|---|---|
| `protocol.ts` (edit) | Add `exportSnapshot`, `validateSnapshot`, `restoreSnapshot`, `quarantineDatabase` commands + responses; snapshot bytes move as transferable `ArrayBuffer`. |
| `handlers/snapshot.ts` | `VACUUM INTO` + `exportFile` out; validate bytes (magic, integrity, schema, version); `importDb` swap + reopen. |
| `init.ts` (edit) | Invalid DB → quarantine + recovery state, never delete (§4). |

### Sync engine (`src/sync/`, new)

| File | One job |
|---|---|
| `types.ts` | `Manifest`, `SnapshotEntry`, `ProviderAdapter` interface, sync status types. |
| `manifest.ts` | Parse/validate/serialize manifest; ancestor/descendant checks on the parent chain. Pure, heavily tested. |
| `decide.ts` | The §5 decision table as a pure function: local state + manifest → action. Pure, heavily tested. |
| `engine.ts` | Orchestrates check/pull/push per provider, debounce, online/visibility triggers, retry/backoff, status events to UI. |
| `localState.ts` | IndexedDB wrapper: device id, connections, tokens, last-synced, dirty flag. |
| `crypto.ts` | Passphrase → key (PBKDF2), AES-GCM encrypt/decrypt snapshot bytes. |
| `hash.ts` | SHA-256 hex of bytes (WebCrypto). |
| `pkce.ts` | Code verifier/challenge, authorize URL, code exchange, refresh — shared by Dropbox/OneDrive. |
| `providerConfig.ts` | Public client ids + redirect URIs; empty id = provider hidden. |
| `providers/dropbox.ts` | Dropbox adapter. |
| `providers/googleDrive.ts` | Google Drive adapter (GIS token client). |
| `providers/oneDrive.ts` | OneDrive adapter (Graph). |
| `providers/webdav.ts` | WebDAV adapter. |
| `providers/s3.ts` + `sigv4.ts` | S3-compatible adapter + request signing. |
| `fakeProvider.ts` | In-memory adapter for tests and for developing the UI before any real provider exists. |

Adapter interface (the whole contract; every provider is this and
nothing more):

```ts
interface ProviderAdapter {
  id: string;
  displayName: string;
  connect(): Promise<{ accountLabel: string }>;
  disconnect(deleteRemote: boolean): Promise<void>;
  getManifest(): Promise<Manifest | null>;      // null = empty
  putSnapshot(entry: SnapshotEntry, bytes: Uint8Array): Promise<void>;
  getSnapshot(entry: SnapshotEntry): Promise<Uint8Array>;
  putManifest(manifest: Manifest, expectedRev?: string): Promise<void>;
  deleteSnapshot(entry: SnapshotEntry): Promise<void>;
}
```

`expectedRev` is the conditional-write hook (Dropbox `rev`, Drive
`version`, Graph `eTag`/`If-Match`, S3 `If-Match` where supported):
if the manifest changed under us, the write fails and the engine
re-runs the decision instead of clobbering another device's sync.

### UI

| File | One job |
|---|---|
| `index.html` (edit) | **Storage** menu item directly above Import/Export, as Jim specified. |
| `public/pages/storage.html` | Storage page shell: explanation, provider cards container, snapshots/restore, encryption settings. |
| `src/ui/views.ts` (edit) | Add `#view-storage` to the view list. |
| `src/ui/pageLoader.ts` (edit) + `public/sw.js` (edit) | Load + precache `storage.html`; bump cache name. OAuth callback handling must bypass the cache. |
| `src/ui/storage.ts` | Render provider cards + statuses (lit-html), wire connect/disconnect/sync-now. |
| `src/ui/storageRestore.ts` | Snapshot list per provider, restore confirm flow. |
| `src/ui/storageConflict.ts` | Conflict banner + resolution choices (§5). |
| `src/ui/recovery.ts` | Startup-corruption recovery screen (§4). |
| `src/ui/dom.ts` (edit) | Typed lookups for the new static elements. |
| `src/ui/setup.ts` (edit) | Wire storage setup; mark dirty after mutating commands (via client wrapper, one place). |

Header badge: the existing "Local Database" badge gains sync state
in plain words — e.g. "Local Database · Backed up to Dropbox 2:41 PM"
or "· Backup needs sign-in" — always honest, never a spinner that
lies. Dark-mode contrast and obvious active states per standing
preference.

### Two platform spikes before Phase 1 code

1. **COOP/COEP vs. OAuth.** The site sends
   `Cross-Origin-Opener-Policy: same-origin` and
   `Cross-Origin-Embedder-Policy: require-corp` (for SQLite WASM).
   COOP `same-origin` severs `window.opener`, which breaks
   popup-based OAuth (Google GIS, MSAL popup) and can break
   redirect-return detection. The SAHPool VFS does not need
   SharedArrayBuffer, so options are: (a) use full-page redirect
   flow everywhere (proposed default — works under current headers,
   state survives via sessionStorage), or (b) relax COOP to
   `same-origin-allow-popups` and re-verify OPFS/SQLite in Chrome,
   Edge, Firefox, Safari. Spike decides; redirect flow is the
   fallback that is known to work.
2. **Snapshot round-trip proof.** `VACUUM INTO` + `exportFile` +
   `importDb` on the real database, in the real worker, with
   integrity check — including the exact pool filename conventions
   (SAHPool normalizes names; `importDb` must be given the identical
   name string the open call uses, or the restored file is silently
   a different, empty database). This is Phase 0's core test.

## 10. Build order (walking skeleton, runnable after each phase)

- **Phase 0 — Safety + local snapshot.** Quarantine-instead-of-delete
  + recovery screen (§4); worker snapshot export/validate/restore;
  "Download database file (.sqlite3)" and "Restore from database
  file" on the Import/Export page as the manual version of
  everything cloud sync will automate. Tests: snapshot round-trip,
  corrupt-file rejection (truncated, wrong magic, newer schema),
  quarantine path. *This phase alone fixes the data-loss bug and
  proves the file format.*
- **Phase 1 — Engine + Dropbox.** Manifest, decision table, local
  state, engine, Storage page, fake provider tests, then the real
  Dropbox adapter. Encryption (§7) lands here if Jim approves it,
  before any real financial data reaches a cloud. End-to-end test
  with Jim's Dropbox: connect, back up, change data, sync, restore
  on a second browser profile, force a conflict and resolve it.
- **Phase 2 — Google Drive.** GIS token client, appdata scope,
  needs-sign-in state handling. Multi-provider redundancy becomes
  real here: same revision pushed to Dropbox + Drive, pull from
  whichever is current.
- **Phase 3 — OneDrive.** PKCE via shared helpers, Graph app folder,
  daily-reauth state handling.
- **Phase 4 — WebDAV/Nextcloud + S3-compatible.** Credential-entry
  providers, SigV4 with AWS test vectors, CORS guidance in UI.
- **Phase 5 — Hardening.** Pruning edge cases, conflict UX polish,
  provider spikes for Box/pCloud/Yandex, docs for self-hosters
  (app-registration walkthroughs), `ARCHITECTURE.md` final pass.

Each phase: tests green, `npm run format`, sprint log updated,
review packet per AGENTS.md §7. No phase merges to `main` (deploys)
until Jim's file-by-file review of that phase.

## 11. Non-goals

- **No CentiCopia server, ever, in this design.** No accounts with
  us, no telemetry, no token custody. If a provider needs a server,
  it doesn't get supported.
- **No real-time collaboration / multi-user.** One user's devices.
- **No row-level merge** (see §5). Future work would need
  `updated_at` + tombstones on every table and a merge spec of its
  own; the manifest/parent-chain design here does not block it.
- **No sharing links, no public backups.** App-folder only.
- **No change to JSON export/import format** or CSV import.
- **No background sync when the app is closed.** A web page cannot
  promise that; sync happens when CentiCopia is open and online.
  The UI wording must not imply otherwise.

## 12. Decisions (Jim, Dec 26, 2026)

Spec approved Dec 26, 2026; Phase 0 started same day. Jim's answers:

1. **Encryption:** prompt at first connect, pre-checked
   ("Encrypt cloud copies (recommended)").
2. **Auto-pull:** restore automatically when local is clean and the
   cloud head is simply newer. Conflicts always ask.
3. **Retention:** user setting on the Storage page ("Keep last N
   snapshots per provider"), default 10.
4. **Push timing:** immediately after each change (coalescing changes
   that land while an upload is already in flight).
5. **Provider order:** Dropbox → Google Drive → OneDrive, as proposed.
6. **App registrations:** yes — create the Dropbox / Google /
   Microsoft developer apps together, walked through console by
   console as each phase starts.
7. **OAuth implementation:** official SDKs (Dropbox SDK, MSAL) —
   Jim's call: "no need to re-invent the wheel." This supersedes the
   hand-rolled proposal in §6/§9; those sections' dependency notes
   are updated when Phase 1/3 adds each SDK. Google still uses the
   GIS token client (that is Google's official browser path).

## 13. Risks, stated plainly

- **Whole-file conflicts will happen** if two devices edit offline.
  The design makes them visible and reversible, not impossible.
  Anyone promised more than that by a file-sync design is being
  sold something.
- **Google/OneDrive re-auth friction** (§6) means those backups can
  silently go stale if the user ignores "needs sign-in." Mitigation:
  honest header badge + per-provider last-successful-backup time,
  and Dropbox (durable refresh) as the always-on anchor.
- **Token storage in IndexedDB** is readable by any script running
  on the app origin. CentiCopia loads no third-party scripts except
  Google's GIS client in Phase 2, and lit-html escaping (no
  `unsafeHTML`) is already the rule. That is the standard browser-app
  posture; it is not hardware-keychain security, and the spec should
  not pretend otherwise. Encryption (§7) is what protects the data
  itself if tokens leak.
- **Provider API/policy changes** can break an adapter (scope
  reviews, preview permissions like OneDrive AppFolder). The adapter
  boundary contains the damage to one file; local data is never at
  risk from a provider change.
- **Snapshot size growth:** VACUUM-compacted SQLite for personal
  finances stays in the low megabytes for years; whole-file upload
  per change is fine at that scale. If a database ever reached
  hundreds of MB, chunked/resumable upload per provider becomes
  necessary — noted, not built.
