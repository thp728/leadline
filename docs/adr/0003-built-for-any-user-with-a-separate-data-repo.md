# Built for any user, with a separate data repo

**Status:** accepted.

Leadline is meant for anyone running their own job search, one user per
install, with no hosting, accounts or login. So nothing in the code, docs or
skill may name one user's roles, cities, criteria or routines. Every
user-specific value is read at run time from the user's **Data repo**.

- **Data repo**: a private Git repo, `~/.leadline` by default, found from
  `--data-dir`, then `LEADLINE_DATA_DIR`, then machine config, then the
  default. An explicit setting that is missing or invalid stops with an error;
  Leadline never falls back to another location or searches parent folders.
- **Profile**: `profile.toml` in the Data repo holds the target roles, the
  company size range, the locations, and the fit **Criteria**, each with an id
  and a question. It is the authority on what the user is looking for. Sources
  such as the YC importer read their filters from it, and Verdicts give one
  reason per Criterion id. `leadline init` writes a starting Profile.
- **One file per Company**: `companies/<slug>.json` holds the Company, its
  People, its Opportunities and their Moves. Diffs stay readable, and two
  machines editing different Companies never conflict.
- **Any machine may write.** Each write commits to the Data repo with a message
  naming the change. `leadline sync` pulls with a rebase, then pushes to the
  Data repo's own Git remote, whatever that is. The Data repo's history is the
  undo for direct writes.
- **Made-up data only in this repo.** Code, tests, fixtures, issues, ADRs and
  commit messages use invented companies and people. The mock corpus generator
  becomes an **Example data repo** under `examples/`, which tests, development
  and the public demo (ADR-0005) run against. A privacy check on commit rejects
  data files outside `examples/`.
- **The user's own routines live outside Leadline**, in their notes: when they
  run it, what they approve, where they keep interview prep. Links (ADR-0002)
  are how Leadline points there.

## Considered options

- **Keep `data/` inside the code repo, gitignored.** No history, no backup and
  no sync, one ignore rule away from publishing contacts in a public repo.
- **One `db.json`.** Any two edits made on different machines conflict.
- **SQLite.** Can't be diffed or merged through Git.
- **A single writer machine, as Cairn has.** Cairn needs one for plan and
  apply. Leadline's writes are small and touch one Company, so per-company
  files make conflicts rare without it.
- **Criteria kept in the user's own notes and read by path.** Ties Leadline to
  one user's note layout. A user whose criteria live elsewhere keeps the
  Profile in step with them as their own routine.
- **A hosted multi-account service.** A different product, with auth, storage
  and privacy duties no single job search needs.

## Consequences

- `data/` and its dossiers are retired. `leadline show <slug>` replaces the
  dossier.
- Tests and development always name their data folder; nothing auto-discovers
  `~/.leadline`.
- A Company's slug is its file name, so a slug is assigned once and never
  changes.
