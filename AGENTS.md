# Agent notes: leadline

Standalone personal tool. Read `README.md` first; this file only covers what an
agent should do differently from a generic codebase.

**Redesign in progress.** ADRs 0002–0005 replace the design the current code
implements: the Opportunity replaces the Lead, a separate Data repo replaces
`data/`, an AXI CLI and one skill become the main interface, and the UI is
rebuilt read-only. The README, the sections below and the code describe the old
design until the rebuild lands. Don't extend Leads, Attempts, the ladder, the
brief or dossiers; build to the new ADRs and the v1 spec issue.

## Interfaces, in order of preference

1. **JSON** - `GET /api/leads?status=sourced&roles=1` and `GET /api/leads/<company-slug>`.
   Read these rather than scraping the HTML.
2. **CLI** - `node scripts/cli.mjs list --json`, `... add-person --company <slug> --name "..."`.
3. **Markdown dossiers** - `data/dossiers/<slug>.md`, regenerated on every write.

## Rules

- **Never send anything.** No DMs, no email, no LinkedIn automation. The tool
  tracks state; the human writes and sends. This is a hard boundary, not a
  preference.
- **Never fetch a third-party API from a page render or route handler.** All
  fetching belongs in `lib/ingest.mjs`, invoked by the CLI. The UI must keep
  working offline from `data/db.json`.
- **Every new fact needs provenance.** Add a `sources[]` entry with `source`,
  `url` and `fetchedAt`. A field without a source and a date is a rumour.
- **Never present an inferred email as verified.** `emailVerified` stays false
  until a human or a verification service confirms it.
- **`data/` is personal and gitignored.** Do not add lead data, contacts or
  notes to git, to fixtures, or to a commit message.
- **Do not add a second source adapter** unless a specific gap is named. One
  working adapter beats four half-built ones.
- **Never run `pnpm build` while `pnpm dev` is running.** They share
  `.next`; the build overwrites the dev server's chunks and every page 500s with
  `Cannot find module './NNN.js'`. Stop dev, `pnpm clean`, then rebuild.

## Where to change things
| Task | File |
|---|---|
| New source (HN, VC portfolio, funding) | `lib/ingest.mjs` + a subcommand in `scripts/cli.mjs` |
| Decisions: slug, domain, dedupe, lead ids, both status machines, the ladder, revisit dating, migration, list filters, morning buckets | `lib/core.mjs` + `test/core.test.mjs` |
| JSON persistence / dossiers / one-time migration write-back | `lib/store.mjs` + `test/store.test.mjs` |
| Morning screen | `app/page.js` |
| Table, filters, detail view | `app/leads/page.js`, `app/c/[slug]/page.js` |
| Lead page: Attempts, ladder proposals, next-touch override, revisit date | `app/l/[leadId]/page.js` + `app/actions.js` |
| Name-a-human, Lead status, research state forms | `app/c/[slug]/page.js` + `app/actions.js` |
| Styling | `app/globals.css` (no UI library, no Tailwind) |

## Agent skills

### Issue tracker

GitHub Issues on `thp728/leadline`, via `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical roles, label strings equal to their names. See
`docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` plus `docs/adr/`. See `docs/agents/domain.md`.

### When to call which skill

Matt Pocock's skills are installed at repo scope under `.agents/skills/`, pinned by
`skills-lock.json`. The build runs design → spec → tickets → code:

- `grill-with-docs` to settle a design, recording ADRs and glossary terms as
  they resolve. `grilling` when nothing needs writing down.
- `to-spec` turns a settled design into a spec issue; `to-tickets` breaks a
  spec into sub-issue tickets with native blocking edges; `triage` moves an
  issue through the labels; `wayfinder` maps work too big for one session.
- `implement-spec` builds a whole spec's ticket graph through subagents;
  `implement` builds one ticket. Both build test-first with `tdd` and finish
  with `code-review`.
- `diagnosing-bugs` when something is broken or slow. Its feedback loop runs on
  the Example data repo.
- `codebase-design` before designing or changing a module's interface;
  `improve-codebase-architecture` to hunt for deepening opportunities.
- `domain-modeling` when a term is added or changes meaning, or a decision is
  hard to reverse.
- `prototype` when a question needs runnable code to answer, on Example data
  only.
- `research` for facts from primary sources; `handoff` to pass a session on.
- `writing-for-agents` before editing this file, a skill under `.agents/`, or
  the shipped `skills/leadline/`.
- `setup-matt-pocock-skills` has already run; rerun it only to change the
  tracker, labels or domain-doc layout.
