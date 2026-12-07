// Module boundaries and layering for src/ (ADR-0006, src/README.md).
//
// Rules match on folder depth: each folder directly under src/ is a module, its
// root files are its entry points, and anything in a subfolder (lib/, tests/) is
// private. A new module or subfolder needs no change here.

const MODULE_TESTS = "^src/[^/]+/tests/";

/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  forbidden: [
    {
      name: "module-internals-from-outside",
      comment:
        "Code outside a module imports only its entry points, the files at the module's root.",
      severity: "error",
      from: { path: "^src/([^/]+)/" },
      to: { path: "^src/[^/]+/[^/]+/", pathNot: "^src/$1/" },
    },
    {
      name: "module-internals-from-app-code",
      comment:
        "Files directly in src/, such as the bin entry, import entry points only.",
      severity: "error",
      from: { path: "^src/[^/]+$" },
      to: { path: "^src/[^/]+/[^/]+/" },
    },
    {
      name: "tests-through-entry-points",
      comment:
        "A module's tests import entry points, any module's, plus their own tests/ folder. Never lib/.",
      severity: "error",
      from: { path: "^src/([^/]+)/tests/" },
      to: { path: "^src/[^/]+/[^/]+/", pathNot: "^src/$1/tests/" },
    },
    {
      name: "tests-only-from-tests",
      comment: "Nothing but tests imports a tests/ folder.",
      severity: "error",
      from: { pathNot: MODULE_TESTS },
      to: { path: MODULE_TESTS },
    },
    {
      name: "no-circular",
      comment: "No dependency cycles.",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "core-imports-no-module",
      comment: "core is pure and imports nothing else in src/.",
      severity: "error",
      from: { path: "^src/core/", pathNot: MODULE_TESTS },
      to: { path: "^src/", pathNot: "^src/core/" },
    },
    {
      name: "data-and-sources-import-only-core",
      comment: "data and sources import only core.",
      severity: "error",
      from: { path: "^src/(data|sources)/", pathNot: MODULE_TESTS },
      to: { path: "^src/", pathNot: "^src/(core|$1)/" },
    },
    {
      name: "cli-never-imports-server",
      comment: "cli imports core, data and sources, never server.",
      severity: "error",
      from: { path: "^src/cli/", pathNot: MODULE_TESTS },
      to: { path: "^src/server/" },
    },
    {
      name: "server-never-imports-cli-or-sources",
      comment: "server imports core and data only.",
      severity: "error",
      from: { path: "^src/server/", pathNot: MODULE_TESTS },
      to: { path: "^src/(cli|sources)/" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
  },
};
