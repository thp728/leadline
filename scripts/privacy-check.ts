// Refuses data-shaped files outside the Example data repo (ADR-0003, ADR-0006).
//
//   node scripts/privacy-check.ts           checks every tracked file (CI)
//   node scripts/privacy-check.ts --staged  checks the files staged for commit (pre-commit hook)
//
// Exits 1 and names each offending file, or exits 0 silently.
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";

const DATA_FILE_NAMES = new Set(["profile.toml", "db.json"]);

/** Returns the repo-relative paths that look like a user's data and sit outside `examples/`. */
export function findDataFiles(paths: readonly string[]): string[] {
  return paths.filter((path) => {
    if (path.startsWith("examples/")) return false;
    const name = posix.basename(path);
    if (DATA_FILE_NAMES.has(name)) return true;
    return (
      name.endsWith(".json") &&
      posix.basename(posix.dirname(path)) === "companies"
    );
  });
}

function gitPaths(args: string[]): string[] {
  return execFileSync("git", [...args, "-z"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
}

// Not `import.meta.main`: the hook runs whatever Node is on PATH, and Node 22 lacks it.
const invokedDirectly =
  process.argv[1] !== undefined &&
  realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  const staged = process.argv.includes("--staged");
  const paths = staged
    ? gitPaths(["diff", "--cached", "--name-only", "--diff-filter=ACMR"])
    : gitPaths(["ls-files"]);
  const found = findDataFiles(paths);
  if (found.length > 0) {
    console.error(
      "privacy check: data files belong in your Data repo, not here. Only made-up data under examples/ may be committed.",
    );
    for (const path of found) console.error(`  ${path}`);
    process.exitCode = 1;
  }
}
