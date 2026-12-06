# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues in `thp728/leadline`. Run every
`gh` call as `scripts/leadline-gh <gh arguments>`, from the Mac or the laptop: on
the Mac, plain `gh` is signed in to an account that can't write here.

The repo is public. Issues describe behaviour and screens with made-up data
only, never real companies a user is pursuing, contact details or notes.
Anything personal stays in the user's Data repo (ADR-0003).

## Conventions

- **Create an issue**: `scripts/leadline-gh issue create --title "..." --body-file <path>`.
- **Read an issue**: `scripts/leadline-gh issue view <number> --json number,title,body,labels,comments`.
- **List issues**: `scripts/leadline-gh issue list --state open --json number,title,body,labels,comments`.
- **Apply / remove labels**: `scripts/leadline-gh issue edit <number> --add-label "..."` / `--remove-label`.
- **Close**: `scripts/leadline-gh issue close <number> --comment "..."`.
- **Blocking**: GitHub's native issue dependencies only, never a
  `Blocked by:` line in the body, which GitHub's `is:blocked` filter can't see.
  Add edges with `scripts/leadline-gh issue create --blocked-by <n>,<n> ...` or
  `scripts/leadline-gh issue edit <child> --add-blocked-by <blocker>`. If the laptop's `gh` rejects the flag,
  use `scripts/leadline-gh api --method POST repos/thp728/leadline/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`,
  where `<blocker-db-id>` is the blocker's database id
  (`scripts/leadline-gh api repos/thp728/leadline/issues/<n> --jq .id`), not its `#number`.

The wrapper sets `GH_REPO`, so no `-R` flag is needed. A body goes on stdin with
`--body-file -`.

## Pull requests as a triage surface

**PRs as a request surface: no.** Single-user tool; `/triage` reads this flag.

## When a skill says "publish to the issue tracker"

Create a GitHub issue. Specs go there too — not into `docs/`. `docs/` holds
`adr/` and `agents/` only.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Specs and their tickets

A spec is one issue labelled `spec`, and its tickets are **sub-issues** of it, so
the spec tracks itself through `sub_issues_summary`. File a ticket under its spec
with `scripts/leadline-gh issue create --parent <spec> ...`, or attach one later
with `scripts/leadline-gh issue edit <spec> --add-sub-issue <ticket>`. A spec issue carries no
triage label: it is a parent, not grabbable work, and `ready-for-agent` on a
parent puts the spec at the top of every frontier query.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as
tickets. Maps and tickets carry only `wayfinder:*` labels, never a triage label:
they are decisions, not implementation work.

- **Map**: one issue labelled `wayfinder:map`, holding Destination / Notes /
  Decisions so far / Not yet specified / Out of scope.
  `scripts/leadline-gh issue create --label wayfinder:map`.
- **Child ticket**: a sub-issue of the map, as in **Specs and their tickets**
  above. Labels: `wayfinder:<type>` — `research`, `prototype`, `grilling` or
  `task`.
- **Blocking**: native issue dependencies, the canonical and UI-visible form.
  Add an edge with
  `scripts/leadline-gh api --method POST repos/thp728/leadline/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`,
  where `<blocker-db-id>` is the blocker's numeric database id
  (`scripts/leadline-gh api repos/thp728/leadline/issues/<n> --jq .id`), not its `#number`.
  GitHub reports `issue_dependencies_summary.blocked_by` — open blockers only,
  the live gate.
- **Claim**: `scripts/leadline-gh issue edit <n> --add-assignee @me`, the session's first write.
  The assignee *is* the claim; an open, unassigned ticket is unclaimed.
- **Resolve**: `scripts/leadline-gh issue comment <n> --body "<answer>"`, then
  `scripts/leadline-gh issue close <n>`, then append a context pointer to the map's
  Decisions-so-far.
- **Frontier query**: open, unassigned children of the map with
  `issue_dependencies_summary.blocked_by == 0`; first in map order wins.
