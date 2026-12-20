# A TypeScript package of deep modules, built with pnpm

**Status:** accepted. Amended 20 Dec 2026: the package is the scoped
`@thp728/leadline`, because npm refused `leadline` as too similar to `readline`.

v1 is rebuilt from scratch (ADRs 0002–0005), so the toolchain and layout are
chosen for the codebase's long-term health rather than carried over from v0's
plain `.mjs` files and Next.js app.

## Toolchain

- **pnpm** for install, scripts, linking and publishing. The package still
  lands on the npm registry, so any package manager can install it.
- **Node 24 or later**, pinned for development by the repo's mise config.
- **TypeScript, run as-is in development.** Node strips types natively, so
  scripts and the CLI run from `.ts` source with no build step. `tsconfig` sets
  `erasableSyntaxOnly`, so nothing needs more than stripping, and
  `rewriteRelativeImportExtensions`, so `./x.ts` imports become `./x.js` in the
  output. `tsc` checks types and builds `dist/` for publishing, since Node
  doesn't strip types inside `node_modules`.
- **Vitest** for every test in the repo, the CLI's and, in M2, the UI's. Inline
  snapshots pin each command's output, which is the contract ADR-0004 makes.
- **Biome** for lint and format. A Biome rule restricts `fetch` to the
  `sources` module.
- **dependency-cruiser** for module boundaries and layering, below.
- **One CI workflow** on push and pull request: typecheck, lint, boundaries,
  tests and the privacy check.

## Repo layout

```
src/            the leadline package's source (below)
ui/             M2: Vite + React, its own private pnpm workspace package (ADR-0009)
skills/leadline the shipped skill (ADR-0007)
examples/       the Example data repo (ADR-0003)
scripts/        repo tooling: the privacy check, the issue-tracker wrapper
.githooks/      pre-commit runs the privacy check
docs/           adr/ and agents/ only
```

The root is the published `leadline` package. The UI is a workspace package so
its React, Vite and DOM types stay out of the CLI's dependencies and
`tsconfig`, and it imports the contract types from the root package.

## Modules are deep

Each folder directly under `src/` is a module: a lot of behaviour behind a small
interface.

- A module's **entry points** are its root files, such as `src/core/verdict.ts`.
  Everything in its subfolders is private: `lib/` holds implementation and
  `tests/` its tests. A module exposes several small entry points rather than
  one barrel that re-exports a subtree.
- Code outside a module imports only its entry points. A module's own files
  import each other freely.
- Tests import only entry points, any module's, plus their own `tests/`
  fixtures. Nothing else imports a `tests/` folder.
- No dependency cycles.
- Files directly in `src/`, such as the bin entry, are app code and import
  entry points only.

The modules and their layering:

| Module | Holds | May import |
| --- | --- | --- |
| `core` | Zod record schemas, transitions, Verdict checks, slugs and dedupe, schema migrations, read models, the home view. Pure: no I/O, and today is an argument. | nothing else in `src/` |
| `data` | Finding the Data repo, machine config, reading and writing its files, git | `core` |
| `sources` | The YC importer and the job-board probe. The only module that reaches the network. | `core` |
| `cli` | The dispatcher, one handler per command, TOON and JSON output | `core`, `data`, `sources` |
| `server` | M2: the read-only Hono app (ADR-0009) | `core`, `data` |

dependency-cruiser enforces the boundary rules by folder depth: a module's root
files are public and anything in a subfolder is private, so a new subfolder
never needs a config change. The layering table is written into the same config
as forbidden rules.

## Privacy check

`scripts/privacy-check.ts` rejects data-shaped files, such as
`companies/*.json` or `profile.toml`, outside `examples/`. `.githooks/pre-commit`
runs it, enabled by a `prepare` script that sets `core.hooksPath`, and CI runs it
again, since a hook can be skipped.

## Packaging and releases

- The package is `@thp728/leadline`, with a `leadline` bin built from
  `dist/`. It was to be the unscoped `leadline`, but npm refused that name as
  too similar to `readline` when `0.1.0` was first published. In M2 the built UI is placed in the package when it is packed (ADR-0009).
- During M1 each machine runs it from a clone with `pnpm link --global`. `0.1.0`
  is published when the M1 command set works end to end, and the published
  package is what gets used from then on.
- A version tag triggers a CI publish with npm trusted publishing, so no token
  is stored and each release carries provenance. Trusted publishing is set up on
  a package that already exists, so `0.1.0` is published once by hand.
  GitHub generates release notes.

## Considered options

- **A bundler (tsup or tsdown) for a single-file CLI.** A second build tool for
  a startup-time gain an agent calling a few commands won't notice.
- **JavaScript with JSDoc types.** No build, but clumsy type syntax.
- **`node:test` for the CLI.** No dependency, but the UI would need Vitest
  anyway, leaving two runners and two assertion styles.
- **A full monorepo of `packages/core`, `packages/cli` and so on.** Each would
  need its own build and version for reuse nobody needs; the module boundaries
  already make that split mechanical if it ever comes.
- **The UI inside `src/`.** React and Vite would join the CLI's dependencies,
  and one `tsconfig` would cover both DOM and Node code.
- **A layered layout without private subfolders, policed by Biome's restricted
  imports.** It can't express "private subfolder" or catch cycles.
- **ESLint and Prettier.** Stronger plugins, but two tools and several plugins.
- **release-please or Changesets, with a generated changelog.** Worth it once
  someone else reads release notes, not before.
- **Node 22 as the floor.** It reaches end of life in April 2027, and holding it
  would mean testing on two majors.

## Consequences

- v0's Next app, `lib/`, scripts, tests, mock corpus and `data/` handling are
  deleted in one change, rather than replaced piece by piece.
- `src/README.md` documents the deep-module rules, and `AGENTS.md` points to it.
- Every machine that develops Leadline needs Node 24 and pnpm.
