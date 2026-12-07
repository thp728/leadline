# src/: deep modules

Each folder directly under `src/` is a **module**: a lot of behaviour behind a
small interface (ADR-0006). `pnpm lint:boundaries` (dependency-cruiser, with its
rules in `.dependency-cruiser.mjs`) enforces everything below by folder depth,
so a new module or subfolder needs no config change.

## The rules

**Entry points are a module's root files.** `src/core/verdict.ts` is public;
everything in a subfolder is private. `lib/` holds the implementation and
`tests/` holds the tests. Give a module several small entry points, one per
job, such as `verdict.ts`, `transitions.ts` and `slug.ts`, rather than an
`index.ts` barrel that re-exports a subtree. A small entry point keeps its
importers' dependencies narrow and says what it does by its name.

**Code outside a module imports only its entry points.** From `src/cli/`,
import `../core/verdict.ts`, never `../core/lib/criteria.ts`. Files directly in
`src/`, such as the `leadline.ts` bin, are app code and follow the same rule.
Rule names: `module-internals-from-outside`, `module-internals-from-app-code`.

**A module's own files import each other freely.** `src/core/verdict.ts` may
import `./lib/criteria.ts`, and one `lib/` file may import another.

**Tests go through entry points.** A test in `src/core/tests/` imports entry
points, of its own module or any other, plus files in its own `tests/` folder,
such as fixtures. It never imports a `lib/` file, so a test survives any
refactor that keeps the entry point's behaviour. Rule name:
`tests-through-entry-points`.

**Nothing but tests imports a `tests/` folder.** Fixtures and helpers stay out
of shipped code. Rule name: `tests-only-from-tests`.

**No dependency cycles.** Rule name: `no-circular`.

**Modules are layered.** `core` imports no other module, `data` and `sources`
import only `core`, `cli` imports `core`, `data` and `sources` but never
`server`, and `server` imports only `core` and `data`. Tests are exempt, since
they may import any module's entry points. `AGENTS.md` says which module owns
which job.

Two conventions live elsewhere. Biome refuses `fetch` outside `src/sources/`.
Relative imports name the `.ts` file, which Node runs directly in development
and `tsc` rewrites to `.js` in `dist/`.

## Copy-me example

```
src/core/
  verdict.ts            entry point: judge(), the Verdict type
  slug.ts               entry point: slugFor(), sameDomain()
  lib/
    criteria.ts         private: matching reasons to Profile Criteria
  tests/
    verdict.test.ts     imports ../verdict.ts, never ../lib/criteria.ts
    fixtures.ts         private to core's tests
```

```ts
// src/core/verdict.ts: an entry point
import { matchReasons } from "./lib/criteria.ts";

export function judge(/* ... */) {
  // ...
}
```

```ts
// src/cli/judge.ts: another module, through the entry point
import { judge } from "../core/verdict.ts";
```
