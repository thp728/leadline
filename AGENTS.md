# Agent notes: leadline

A job-search pipeline any user runs on their own Data repo. Read `README.md` first; this file only covers what an
agent should do differently from a generic codebase.

ADRs 0002–0009 are the design, and the v1 spec issue holds the scope and
command set. Build to them. The Lead, Attempts, the ladder, the brief and
dossiers belong to v0, which is retired.

## Toolchain

`mise.toml` pins Node 24 and pnpm 12. A machine's global Node or pnpm may be
older, so run every command inside the repo, where mise selects the pinned
versions, or through `mise exec -- pnpm ...`. `pnpm check` runs typecheck,
lint, boundaries and tests; it passes before any change is done.

## Interfaces, in order of preference

1. **The `leadline` CLI** (ADR-0004, ADR-0007). TOON by default, `--json` on
   request, `--help` on every command, structured errors on stdout. Agents
   operate Leadline through it.
2. **The Data repo's files**, `profile.toml` and `companies/<slug>.json`
   (ADR-0003), for reading. Write through the CLI, so each write is validated
   and committed.

## Rules

- **Never send anything.** No DMs, no email, no LinkedIn automation. The tool
  tracks state; the human writes and sends. This is a hard boundary, not a
  preference.
- **Fetching happens only in `src/sources/`**, invoked by a command the user
  asks for. Biome refuses `fetch` anywhere else, and the UI reads only the Data
  repo.
- **Every fact has a source and a fetch date.** A field without both is a
  rumour.
- **An inferred email is never Verified.** Only a human confirming it reaches
  the person makes it Verified (see `GLOSSARY.md`).
- **Made-up data only in this repo**: code, tests, fixtures, issues, ADRs and
  commit messages use invented companies and people, and data files live only
  in the Example data repo under `examples/`. The pre-commit privacy check
  (`scripts/privacy-check.ts`) refuses data-shaped files anywhere else. A
  `data/` folder left over from v0 holds a real user's data: leave it unread
  and uncommitted.
- **Keep one source adapter, the YC importer.** Other Companies arrive through
  `leadline add`; add a second adapter only for a specific, named gap.

## Where to change things

The v1 layout (ADR-0006). Modules under `src/` are deep: import a module only
through its root files, never its `lib/` or `tests/`. Read `src/README.md`
before adding a file under `src/`; `pnpm lint:boundaries` enforces it.

| Task | Where |
|---|---|
| A record's shape, a transition, Verdict rules, slugs and dedupe, a schema migration, the home view | `src/core/` |
| Finding the Data repo, machine config, reading and writing its files, git | `src/data/` |
| A source of Companies (the YC importer, the probe); the only place `fetch` is allowed | `src/sources/` |
| A command, its flags, its `--help` and its output | `src/cli/` |
| The read-only UI server and the static demo export (M2) | `src/server/` |
| The UI (M2) | `ui/` |
| The skill agents install | `skills/leadline/` |
| The made-up data tests, development and the demo run on | `examples/` |

## Agent skills

### Issue tracker

GitHub Issues on `thp728/leadline`, via `scripts/leadline-gh`. See `docs/agents/issue-tracker.md`.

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
