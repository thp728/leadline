# A read-only UI with a public demo

**Status:** accepted. Amended by ADR-0009 (the local server and the static demo export).

The data model and CLI are small; the UI is where Leadline shows design and
engineering craft, and it is meant to be seen by people who don't run it. Its
thesis is **the human's view of an agent-run pipeline**: every fact shows its
source and date, and every Verdict shows its reasons, so the user can trust or
correct what an agent did.

- **Read-only.** The craft goes into reading: density, keyboard navigation,
  search, filters, drill-in, timelines and motion. Agents write through the CLI
  (ADR-0004); a second write path would compete with it.
- **Three pages**:
  - **Pipeline**: Opportunities grouped by Status, with due Next actions first.
    The remembering job.
  - **Companies**: the candidates, filterable by Verdict, showing which have an
    open Opportunity. The choosing job.
  - **Company**: facts with sources, the Verdict and its reasons, People, each
    Opportunity's timeline of Moves, and Links. Where both jobs lead.
- **A public demo** runs the same UI on the Example data repo (ADR-0003) and is
  published to GitHub Pages. Nothing in the demo build can read a real Data
  repo.

## Considered options

- **One screen**, with the pipeline beside a Company panel. A stronger design
  piece, but harder to build well. The three pages can be reshaped into it
  later without changing the data.
- **The Company page only**, opened from links the agent posts, with the CLI
  covering the rest. Too thin to show anything.
- **Writes in the UI**, such as confirming a Verdict an agent proposed. More
  interaction to show, at the cost of a second write path.
- **Screenshots and a video instead of a demo.** A design piece that can't be
  clicked is weak evidence.

## Consequences

- The UI must build from any Data repo, including the Example data repo, into
  something GitHub Pages can serve. The stack decision has to meet that.
- The UI comes after the CLI. The CLI and skill ship first and are used for
  real, so the UI is designed against a real pipeline.
- Later candidates, none in v1: a "What changed" view built from the Data
  repo's Git history, writes in the UI, and the one-screen layout.
