# Each data file carries its schema version

**Status:** accepted.

ADR-0003 lets any machine write to the Data repo. Two machines can run
different Leadline versions, and an older one that reads a newer file and
writes it back would drop the fields it doesn't know, silently.

So `profile.toml` and every `companies/<slug>.json` carry a `schemaVersion`
integer.

- A reader refuses a file newer than it understands, with an error that names
  the file and says to upgrade Leadline. Nothing is written.
- A file older than the current version is migrated in memory when read, and
  written in the current version on its next write. Each bump has one numbered
  migration function in the domain core, with its own test.
- `init` and every new Company write the current version.
- Command output, `--json` included, is not versioned. The UI ships inside the
  same package as the CLI, and agents read output live.

## Considered options

- **No version until the first breaking change.** That change would have
  nothing to tell old files from new ones by.
- **One version for the whole Data repo, in a manifest.** Every write would
  check a second file, and per-company files would lose the independence that
  keeps two machines from conflicting.
- **Versioned output documents, as Cairn's ADR 0022 does.** Cairn's agents and
  UI read a contract that outlives a release; Leadline's don't.

## Consequences

- A machine that falls behind fails loudly on the first newer file, rather
  than corrupting it.
- A migration that runs on read must be pure and total: every file at the old
  version maps to a valid file at the new one.
