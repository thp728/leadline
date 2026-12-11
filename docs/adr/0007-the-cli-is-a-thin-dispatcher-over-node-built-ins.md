# The CLI is a thin dispatcher over Node built-ins

**Status:** accepted. Amended 8 Dec 2026: the global flags go before or after
the command, and a non-repeatable flag given twice is refused.

ADR-0004 makes every command and its output a contract that the skill and
tests pin. So the code that decides what a valid command is stays in this repo,
small enough to read in one sitting, and leans on Node built-ins rather than a
CLI framework.

- **Dispatch**: one table of commands. Each entry declares its positionals, its
  flags, a Zod schema for the parsed values, its `--help` text and a handler.
  A single `run(argv, env) → { stdout, exitCode }` drives it, so tests call the
  CLI in-process without spawning.
- **Flags**: `util.parseArgs({ strict: true })` per command. An unknown flag
  throws `ERR_PARSE_ARGS_UNKNOWN_OPTION`, which becomes a structured error and
  exit 2. Repeated flags, such as `judge --reason`, use `multiple: true`. The
  command's Zod schema then checks values like `--verdict` and `--date`, so a
  value is typed and validated in one place. The global flags every command
  takes, `--data-dir`, `--json` and `--help`, go before or after the command
  with the same result, as in `leadline --data-dir <path> show <slug>`; a
  command's own flag before the command exits 2, saying it belongs after. Any
  flag without `multiple: true` given twice, in any positions, exits 2 naming
  it, rather than letting the last one win: two `--data-dir`s are a mistake
  to surface, not a choice to guess at.
- **Output**: TOON through `@toon-format/toon`, the format's own encoder, and
  `--json` on request. One output module owns `help[]` lines, totals,
  truncation with `--full` hints and empty states.
- **Validation**: Zod 4. One schema per record (Profile, Company, Person,
  Opportunity, Move) is both the TypeScript type and the runtime check, and a
  file that fails it is reported by path and field.
- **Profile**: parsed with `smol-toml`. `init` writes the starting Profile from
  a template string with comments that explain each field, since serializing
  TOML drops comments.
- **Git**: the system `git` through `execFile`, behind one small module:
  init, commit named files with a message, pull with rebase, push. It uses the
  user's own identity, credentials and remotes.
- **Machine config**: `$XDG_CONFIG_HOME/leadline/config.toml`, falling back to
  `~/.config/leadline/config.toml`, holding `data_dir`. It is the third place
  ADR-0003's lookup checks.
- **Dates**: calendar dates (Next action, `--until`, a Move's date) are
  `YYYY-MM-DD` strings in the user's local day. Fetch and commit times are
  ISO 8601 in UTC. No date library. The domain core takes today as an
  argument, so tests pin it.
- **The skill** lives at `skills/leadline/` in this repo and installs with
  `pnpm dlx skills add thp728/leadline`. A test reads every `leadline` command
  and flag the skill names and fails if the CLI rejects one, so the skill
  can't drift from the CLI it teaches.

## Considered options

- **`axi-sdk-js`**, the AXI authors' runtime. It gives dispatch, errors and
  TOON, but not per-command flag parsing, and it reserves a self-update command
  that runs a global install, plus hook helpers ADR-0004 rejected. A 0.x
  dependency at the heart of the contract.
- **citty or commander.** Their help and unknown-flag behaviour don't match
  AXI's shape, and their option types would sit beside Zod as a second
  validation layer.
- **Hand-rolled TOON.** The format's quoting and escaping rules are its
  author's to get right.
- **Valibot.** Smaller in a browser bundle, which doesn't matter here; the UI
  reads documents the server already validated.
- **`isomorphic-git` or `simple-git`.** The first brings its own auth for push
  and pull and differs from git on rebase; the second wraps four commands in a
  large API.
- **Full timestamps for every date.** A Next action is due on a day, and a
  timestamp brings back the time-zone off-by-one.

## Consequences

- Adding a command is one table entry, one handler and its tests; nothing else
  registers it.
- ADR-0004's install line becomes `pnpm dlx skills add thp728/leadline`.
- `git` must be on the user's PATH, which a Git-backed Data repo needs anyway.
