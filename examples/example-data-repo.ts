// The Example data repo (ADR-0003): plain files under examples/data/, copied to a
// temp folder and turned into a Git repo with one commit, since the code repo
// can't hold a nested .git.
//
//   import { EXAMPLE_TODAY, exampleDataRepo, testEnv } from "../../../examples/example-data-repo.ts";
//   pnpm example     prints the folder of a fresh copy, for development
//
// What it covers, and why its dates are fixed: examples/README.md.
import { execFileSync } from "node:child_process";
import { cp, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const EXAMPLE_DATA = fileURLToPath(new URL("./data/", import.meta.url));

/**
 * The day the Example data repo is written as of, `YYYY-MM-DD`. Its dates are
 * fixed, so a test that passes this as today sees the same due, overdue and
 * future Next actions and returning parked Opportunities forever.
 */
export const EXAMPLE_TODAY = "2026-12-07";

// A made-up identity, so commits never depend on the machine's Git config.
const GIT_IDENTITY = {
  GIT_AUTHOR_NAME: "Example User",
  GIT_AUTHOR_EMAIL: "user@example.com",
  GIT_COMMITTER_NAME: "Example User",
  GIT_COMMITTER_EMAIL: "user@example.com",
};

/** Copies the Example data repo to a new temp folder, commits it, and returns the folder. */
export async function exampleDataRepo(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "leadline-example-"));
  await cp(EXAMPLE_DATA, dir, { recursive: true });
  const env = await testEnv();
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", dir, ...args], { env, stdio: "pipe" });
  git("init", "--initial-branch=main");
  git("add", "--all");
  git("commit", "--message", "example: data repo");
  return dir;
}

/**
 * An environment for `run()` and Git that ignores the machine's own: HOME is a new
 * empty temp folder, so no machine config, `~/.leadline` or global Git config leaks in.
 */
export async function testEnv(
  overrides: NodeJS.ProcessEnv = {},
): Promise<NodeJS.ProcessEnv> {
  const home = await mkdtemp(join(tmpdir(), "leadline-home-"));
  return {
    PATH: process.env.PATH,
    HOME: home,
    GIT_CONFIG_NOSYSTEM: "1",
    ...GIT_IDENTITY,
    ...overrides,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(`${await exampleDataRepo()}\n`);
}
