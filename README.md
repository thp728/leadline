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

> **Status:** v1's first milestone, M1 (the CLI, the Data repo and the agent
> skill), is complete at version `0.1.0`. M2 adds a read-only UI and a public
> demo.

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

## Install

Needs Node 24 or later and Git.

```sh
pnpm add --global @thp728/leadline     # or: npm install --global @thp728/leadline
leadline --version
```

The package is scoped, since npm refuses `leadline` as too similar to
`readline`. The command it installs is still `leadline`.

pnpm's global bin directory (`~/Library/pnpm/bin` on macOS) must be on your
`PATH`; `pnpm setup` adds it to your shell profile, and pnpm names the
directory if it is missing.

## Install from a clone

For working on Leadline itself. Needs Node 24 or later, pnpm and Git. The repo's `mise.toml` pins Node 24 and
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

pnpm 12 replaced `pnpm link --global` with `pnpm add --global link:<dir>`.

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

## Release

Pushing a `v<version>` tag runs `.github/workflows/release.yml`. It refuses a
tag that isn't `v` plus `package.json`'s version (`scripts/release-tag.ts`),
runs `pnpm check` and the privacy check, publishes to npm with provenance, and
creates the GitHub release with generated notes. npm trusted publishing
authenticates the workflow, so no npm token is stored anywhere. `prepack`
builds `dist/`, and `scripts/package-contents.test.ts` keeps the package to
`dist/`, `README.md`, `LICENSE` and `package.json`.

### Once: publish 0.1.0 by hand

npm sets up trusted publishing only on a package that already exists, so the
first version goes up by hand, and its tag only creates the GitHub release.

1. From a fresh clone of `main` with `package.json` at `0.1.0`, on Node 24 and
   pnpm 12 (`mise install` selects them), log in to the npm account that will
   own the package and publish. `pnpm publish` runs its Git checks, so the
   clone must be on `main`, clean and up to date; npm asks for your
   two-factor code or a browser approval.

   ```sh
   git clone https://github.com/thp728/leadline.git
   cd leadline
   pnpm install --frozen-lockfile
   pnpm check
   pnpm login
   pnpm publish
   pnpm logout
   ```

   This one version has no provenance, since provenance comes only from CI.

2. On npmjs.com, open the `@thp728/leadline` package's **Settings**, and under
   **Publishing access** choose **Require two-factor authentication and
   disallow tokens**. No token can publish, and trusted publishing, set up
   later, still works.

3. Tag the published commit and push the tag. The workflow finds `0.1.0`
   already on npm, skips the publish, and creates the `v0.1.0` GitHub release.
   This run checks only the GitHub release; npm doesn't authenticate the
   workflow until a release CI publishes itself.

   ```sh
   git tag v0.1.0
   git push origin v0.1.0
   ```

Leave trusted publishing for the next release. npm expires a trusted publisher
that hasn't completed a publish within two days of being set up, so set it up
when that release is ready to tag.

### Every release after that

The first release after `0.1.0` sets up trusted publishing between merging the
version bump and pushing the tag. Later releases skip that step.

1. Bump the version in a pull request and merge it. Use `patch`, `minor` or
   `major`; while Leadline is `0.x`, a breaking change is a `minor`.

   ```sh
   pnpm version minor --no-git-tag-version   # edits package.json only
   ```

   Check that the new version isn't already on npm:
   `npm view @thp728/leadline@0.2.0 version` prints nothing.

2. First release after `0.1.0` only: on npmjs.com, open the
   `@thp728/leadline` package's **Settings**, and under **Trusted
   Publisher** choose **GitHub Actions** and enter:

   | Field | Value |
   | --- | --- |
   | Organization or user | `thp728` |
   | Repository | `leadline` |
   | Workflow filename | `release.yml` |
   | Environment name | leave empty |
   | Allowed actions | allow publishing directly with `npm publish` |

   Push the tag within two days. If a setup from an earlier attempt has
   expired, delete it and set it up again just before tagging.

3. On the merged `main`, tag the release commit and push the tag:

   ```sh
   git switch main && git pull
   git tag v0.2.0                            # v plus package.json's version
   git push origin v0.2.0
   ```

The workflow publishes it. On the first CI release, check that the run's
**Publish to npm** step published rather than reporting the version already
on npm, that npm shows provenance for the version, and that the GitHub release
exists. A tag that doesn't match `package.json` fails
before anything is published; delete it (`git push origin :v0.2.0`), fix the
version or the tag, and push again.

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
