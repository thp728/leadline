# Agents drive it through an AXI CLI and one skill

**Status:** accepted. Amended 6 Dec 2026: the home view's counts and choosing
queue moved to M2.

Leadline is operated by agents on the user's behalf, and the user approves
writes. So the CLI is the main interface, built to the
[AXI principles](https://axi.md), and the UI only reads (ADR-0005).

- **Output**: TOON by default. Lists show 3–4 fields per item, more through
  `--fields`, and always report the total ("12 of 40"). Long text is truncated
  with its full length and a `--full` hint. An empty result says so explicitly.
- **Errors**: structured, on stdout. Exit 0 on success, 1 on an error, 2 on an
  unknown flag, so an invented flag fails loudly. stderr is for debug output
  only. Nothing prompts for input.
- **Writes are idempotent**: repeating a command that already applied changes
  nothing and says so.
- **Home view**: a bare `leadline` shows the executable's path, a one-sentence
  description, and the Next actions due today or earlier, with parked
  Opportunities whose return date has arrived. Its `help[]` points to the
  `list` commands for choosing. In M2 it gains a count per Status and the
  choosing queue (Companies not yet judged, and `strong` Companies with no
  open Opportunity), alongside the UI's Pipeline page.
- **Hints**: every output ends with `help[]` lines giving concrete next
  commands with `<slug>`-style placeholders, and every subcommand has a short
  `--help`.
- **One way in for Companies**: every source, whether the YC importer, an agent
  research run or a Company the user names, goes through the same `add`,
  recording where the Company came from. More source adapters can come later
  and call the same `add`.
- **Humans send.** No command sends a message, and nothing automates LinkedIn
  or email. A run that fetches new Companies is a separate command the user
  asks for.
- **One general skill**, `leadline`, installed with `pnpm dlx skills add thp728/leadline` (ADR-0007), teaches
  any agent setup, the choosing and remembering loops and the approval rules,
  reading every user specific from the Data repo.

## Considered options

- **A session-start hook installed by a setup command**, AXI's first choice for
  ambient context. A hook scoped to the Data repo never fires, because agents
  work elsewhere, and a global hook shows the pipeline in every unrelated
  session. It can be added if agents keep forgetting to check Leadline.
- **JSON output by default.** About 40% more tokens than TOON for the same
  rows. `--json` stays available.
- **Plan and apply for writes, as Cairn does.** Each write touches one Company,
  and the Data repo's history undoes it.

## Consequences

- Every command and its output shape are a contract that the skill and tests
  pin.
- The current CLI's flag parser, which accepts unknown flags silently, is
  replaced rather than patched.
