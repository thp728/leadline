# leadline

A job-search pipeline that anyone can run on their own data, driven by agents.
It helps you choose which companies to pursue, remembers where each one stands,
and supports writing to them. You always send.

Leadline is a command-line tool, `leadline`, that an agent operates on your
behalf while you approve its writes. Your data lives in your own private Git
repo, the **Data repo** (`~/.leadline` by default): a `profile.toml` saying
what you are looking for, and one `companies/<slug>.json` file per Company. No
hosting, accounts or login, and nothing in this repo names any one user's
roles, places or contacts.

> **Status:** v1 is being built (milestone M1: the CLI, the Data repo and the
> agent skill). Today the package is scaffolded and `leadline --version` works;
> the commands arrive ticket by ticket.

## How it works

- **Choose.** Companies come in from the YC directory, a job-board probe, or
  by name, and every fact carries its source and fetch date. You judge each one
  with a **Verdict** (`strong`, `maybe` or `no`), giving one reason per
  Criterion in your Profile.
- **Remember.** Deciding to pursue a Company opens an **Opportunity**. Each
  **Move** (a message, a reply, an application, an interview round) is dated,
  and one **Next action** says what is due.
- **Write.** Leadline gives you the facts, the person and the history. It never
  sends a message, automates LinkedIn or sends email.

`GLOSSARY.md` defines every term.

## Install from a clone

Needs Node 24 or later, pnpm and Git. The repo's `mise.toml` pins Node 24 and
pnpm 12; with [mise](https://mise.jdx.dev) installed, it selects them inside
the repo.

```sh
git clone https://github.com/thp728/leadline.git
cd leadline
mise install           # optional: the pinned Node and pnpm
pnpm install           # also builds dist/ and enables the pre-commit hook
pnpm add --global link:.   # puts `leadline` on your PATH
leadline --version
```

pnpm 12 replaced `pnpm link --global` with `pnpm add --global link:<dir>`. Its
global bin directory (`~/Library/pnpm/bin` on macOS) must be on your `PATH`;
`pnpm setup` adds it to your shell profile, and pnpm names the directory if
it is missing.

A published package on npm follows once the M1 command set works end to end.

## Install the agent skill

The `leadline` skill teaches an agent setup, choosing, remembering and the
approval rules. Install it into your agent from this repo:

```sh
pnpm dlx skills add thp728/leadline
```

It lives in `skills/leadline/`, and `src/cli/tests/skill.test.ts` keeps every
command and flag it names in step with the CLI.

## Develop

```sh
pnpm check             # typecheck, lint, module boundaries and tests
pnpm format            # apply Biome's formatting and safe fixes
pnpm privacy           # the privacy check over every tracked file
pnpm build             # emit dist/
```

TypeScript runs as-is in development (`node src/leadline.ts --version`), since
Node strips types; `dist/` exists for the installed bin. The source is a set of
deep modules under `src/`, whose rules `src/README.md` sets out. Tests and
development run on the made-up **Example data repo** under `examples/`, never on
a real Data repo, and the pre-commit hook refuses a data file anywhere else.

## Design

The decisions live in `docs/adr/`:

- [0002](docs/adr/0002-the-opportunity-is-the-unit-of-work.md) The Opportunity is the unit of work
- [0003](docs/adr/0003-built-for-any-user-with-a-separate-data-repo.md) Built for any user, with a separate Data repo
- [0004](docs/adr/0004-agents-drive-it-through-an-axi-cli-and-one-skill.md) Agents drive it through an AXI CLI and one skill
- [0005](docs/adr/0005-a-read-only-ui-with-a-public-demo.md) A read-only UI with a public demo
- [0006](docs/adr/0006-a-typescript-package-of-deep-modules-built-with-pnpm.md) A TypeScript package of deep modules, built with pnpm
- [0007](docs/adr/0007-the-cli-is-a-thin-dispatcher-over-node-built-ins.md) The CLI is a thin dispatcher over Node built-ins
- [0008](docs/adr/0008-each-data-file-carries-its-schema-version.md) Each data file carries its schema version
- [0009](docs/adr/0009-a-local-read-only-server-with-a-static-demo-export.md) A local read-only server, with a static export for the demo

[0001](docs/adr/0001-company-and-lead-are-separate-records.md) records v0's
design and is superseded.

## License

MIT. See `LICENSE`.
