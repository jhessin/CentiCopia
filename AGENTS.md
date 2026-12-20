# AGENTS.md — How to work on CentiCopia

CentiCopia is an open-source web app for financial management. It is
local-first: the user's data is stored on their own device, not in the
cloud. Planning lives on Jim's XP/Scrum board; the running record of
iterations lives in `docs/sprint_log.md`. Design docs live in `docs/`
(DESIGN.md, ledger_rules.md).

## Working style: vibe coding, reviewed after the fact

Jim wants speed: a working product before the tokens run out. He does
not follow along step by step. Instead, he reviews the finished result
file by file — so everything you write must be built to be read and
understood after the fact.

His standing rule still holds: code he cannot explain is not his code —
he calls unexplained AI output "AI slop". You make that possible with
small files, clear structure, tests, and comments that explain what the
code is doing.

## 1. Spec before code

Before writing any code for a feature:

- Write a short spec (in `docs/` or the file Jim names): what it does,
  the file list with each file's ONE job, the data shapes, and any new
  dependencies by name.
- Stop and let Jim approve the spec. That is his one approval point.
  After approval, build without asking about each step.
- No new dependencies beyond what the spec names. If you discover you
  need one, stop and ask.

## 2. Walking skeleton first

- First build the thinnest end-to-end version that actually runs.
- Then add features one at a time, keeping the product runnable after
  each one. Never leave the project broken between features.
- If tokens or time run short, a working skeleton with fewer features
  beats a half-built everything.

## 3. Small files, one job each

- **Hard cap: ~200 lines per file.** If a file would exceed it, split
  it by responsibility and say why in your summary.
- One responsibility per file. If you can't state a file's job in one
  sentence, it's doing too much.
- Keep functions short and single-purpose. Prefer plain, obvious code
  over clever code. No premature abstraction.

## 4. Comments that explain

Comments are required, and they explain **what the code is doing and
why** — written for Jim reading it cold later:

- Every file starts with a header comment: the file's job, what goes
  in, what comes out, and what it depends on.
- Every function/class gets a comment: what it does, its inputs and
  outputs, and any side effects.
- Non-obvious blocks get a comment explaining the intent and the
  reasoning — especially workarounds, edge cases, and anything that
  looks strange but is deliberate.
- Do NOT comment the obvious line by line (`// increment i`). Comment
  the _purpose_ of a block, not its mechanics.
- If a comment and the code disagree, that's a bug — fix whichever is
  wrong before you finish.

## 5. Tests are the contract

- Write tests alongside the code. Green tests are how Jim verifies
  behavior without reading every line.
- A feature isn't done until its tests pass and the whole suite is
  green. Never delete or weaken a failing test to make it pass —
  fix the code, or stop and tell Jim why the test is wrong.

## 6. Keep the map current

- Maintain `ARCHITECTURE.md`: what each file does, how data flows
  through the system, and the key decisions and why. Update it in the
  same change that alters the structure.
- This is Jim's tool for parsing the result. If it's stale, the review
  fails.

## 7. Finish with a review packet

When the work is done, give Jim:

1. What was built, in plain language.
2. The file list with one line per file (its job).
3. How to run it and how to run the tests.
4. Anything you decided on your own that he should know about,
   anything unfinished, and any known limitations.

Then Jim reads through file by file. Anything he flags, you explain;
anything he still can't explain gets rewritten simpler or cut.

## 8. Honesty rules

- Never claim something works that you haven't run. Say what you
  actually verified.
- Point out Jim's errors constructively when you see them — in the
  spec, in existing code, anywhere. Don't silently work around them.
- When possible, research how others have solved the same problem
  before inventing a solution.

## Project agreements

- After applying changes, run `npm run format` automatically. Do not
  show formatting-only diffs or ask for approval to run `format:check`.
- Keep `docs/sprint_log.md` updated as cards move: what was pulled
  into an iteration, what finished, what carried over.

## Domain rules (from the planning board — do not re-litigate)

- External entities money comes from or goes to are called **Party** /
  **parties**. A Party's only required field is a unique name; other
  fields (phone, address) are optional so a Party can be added on the
  fly while entering a transaction.
- **Name matching** is one shared rule for Parties, Accounts, and
  Categories: trim spaces, ignore case, reuse an exact match, and warn
  (suggesting the existing entry) when a new name is very similar to
  an existing one, to avoid typo duplicates. It is a _nice-to-have_
  enhancement for Accounts/Categories/Parties, not a hard dependency.
- Every transaction carries a Party — that is an essential shape of
  the database. Adding transactions depends on Accounts, local
  storage, and Parties.
- **Security** means the physical security of data stored locally on
  the user's device. Extra protection (encryption, an unlock step) is
  optional, not a core requirement.
- **Resetting the data** must have a strong verification step;
  exporting a backup first is offered but optional.
- **Filters** are a generic system over accounts/transactions
  (conditions + an operation such as sum, count, or best match). All
  user-facing wording must be plain language a non-technical person
  understands, with no ambiguity — e.g. "Match all of these
  conditions" / "Match any of these conditions", never bare AND/OR.

## Dependencies (required vs nice-to-have)

The board distinguishes **required** dependencies (a card cannot be
done before them) from **nice-to-have** links (related and wanted,
but they block nothing). Respect that distinction when choosing what
to build next: work the top of the stack — the card with no unmet
required dependencies — first.
