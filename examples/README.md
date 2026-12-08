# The Example data repo

`data/` is a made-up Data repo: a Profile and 18 invented Companies, with their
People, Opportunities and Moves. Tests, development and the M2 demo run on it.
Every company, person, domain and place in it is invented, and every domain ends
in `.example`.

- `example-data-repo.ts`: `exampleDataRepo()` copies `data/` to a temp folder and
  commits it, since this repo can't hold a nested `.git`. `testEnv()` gives an
  environment with an empty `HOME`. `pnpm example` prints the folder of a fresh
  copy.
- `example-data-repo.test.ts`: fails when any file stops passing schema
  validation, or when the data stops covering one of the cases below.
- `fake-web.ts`: a `fetch` that answers from a table, so `probe` and
  `import yc` run in tests without the network.

## Example today: 2026-12-07

Every date in `data/` is fixed, relative to **example today**, 7 December 2026,
exported as `EXAMPLE_TODAY`. A test that passes it as today sees the same due,
overdue and future items forever. Nothing in the data happens after it.

| Relative to example today | Opportunity |
| --- | --- |
| Next action overdue | `brightwater-health` (1 Dec), `kestrel-robotics` (4 Dec) |
| Next action due today | `lumen-forge` |
| Next action in the future | `harbor-loom` (9 Dec), `orbital-pantry` (10 Dec), `glasswing-data` (11 Dec), `hanami-labs` (14 Dec) |
| Parked, return date arrived | `mossbank-energy` (5 Dec) |
| Parked, return date not yet | `copperline-freight` (15 Jan 2027) |

## What it covers

- Every Status, Verdict and Move kind. `moorland-maps` was `accepted` in an
  earlier search, in 2024.
- Unjudged Companies, such as `northwind-ai`, `quill-labs` and `tallow-systems`.
  `harbor-signal` has a Verdict but no Opportunity.
- A closed and reopened Company: `harbor-loom`, `lost`, then `talking`.
- Opportunities with no Person: `kestrel-robotics`, `copperline-freight` and
  `driftwood-analytics`.
- A Verdict with an `unknown` reason, a failed probe (`ironbark-security`),
  probed roles (`kestrel-robotics`), and People with unverified emails, such as
  `harbor-loom`'s founder.
- Long and Unicode text: `northwind-ai`'s one-liner, and `hanami-labs`'s
  name, Person and Moves.

To add a case, add it to the test first, then to `data/`, written as the
commands would write it.
