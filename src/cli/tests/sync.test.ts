// `leadline sync` (ADR-0003): pull the Data repo with a rebase, then push to its
// own remote. Every remote here is a temp bare repo on disk, never the network.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { appendFile, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  EXAMPLE_TODAY,
  exampleDataRepo,
  testEnv,
} from "../../../examples/example-data-repo.ts";
import { run } from "../run.ts";

const TODAY = EXAMPLE_TODAY;

function git(dir: string, env: NodeJS.ProcessEnv, ...args: string[]): string {
  return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", env });
}

/** Replaces each temp folder in output with a stable placeholder. */
function scrub(stdout: string, folders: Record<string, string>): string {
  let out = stdout;
  for (const [name, dir] of Object.entries(folders)) {
    out = out.replaceAll(dir, `<${name}>`);
  }
  return out;
}

/** What sync must leave alone when it refuses: the commit, the tree and the branches. */
function snapshot(dir: string, env: NodeJS.ProcessEnv) {
  return {
    head: git(dir, env, "rev-parse", "HEAD"),
    status: git(dir, env, "status", "--porcelain=v1", "--untracked-files=all"),
    branches: git(dir, env, "for-each-ref", "refs/heads"),
  };
}

/** A new empty bare repo standing in for the Data repo's remote. */
async function bareRemote(env: NodeJS.ProcessEnv): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "leadline-remote-"));
  git(dir, env, "init", "--quiet", "--bare", "--initial-branch=main");
  return dir;
}

/** A second machine's Data repo: a clone of `remote`. */
async function cloneOf(remote: string, env: NodeJS.ProcessEnv) {
  const dir = join(await mkdtemp(join(tmpdir(), "leadline-clone-")), "data");
  execFileSync("git", ["clone", "--quiet", remote, dir], { env });
  return dir;
}

/**
 * Writes a made-up Company file and commits it, as a Leadline write does. No
 * Company-writing command exists yet, so this writes the file directly.
 */
async function writeCompany(
  dir: string,
  env: NodeJS.ProcessEnv,
  slug: string,
  name: string,
): Promise<void> {
  const file = join("companies", `${slug}.json`);
  await writeFile(join(dir, file), `${JSON.stringify({ slug, name })}\n`);
  git(dir, env, "add", "--", file);
  git(dir, env, "commit", "--quiet", "--message", `add: ${slug}`);
}

async function syncJson(dir: string, env: NodeJS.ProcessEnv) {
  const result = await run(["sync", "--data-dir", dir, "--json"], env, TODAY);
  expect(result.exitCode).toBe(0);
  return JSON.parse(result.stdout);
}

const messages = (commits: { message: string }[]) =>
  commits.map(({ message }) => message);

// TOON quotes a short SHA that reads as a number (all digits, or digits with
// one `e`), so match the quoted form too or the snapshot flakes on the hash.
const SHA = /"[0-9a-f]{7,40}"|\b[0-9a-f]{7,40}\b/g;

describe("leadline sync", () => {
  // Two clones, a bare remote and four syncs run real git; under a full `pnpm check` it nears 5s.
  test("two machines writing different Companies end with the same history", {
    timeout: 20_000,
  }, async () => {
    const env = await testEnv();
    const remote = await bareRemote(env);
    const first = await exampleDataRepo();
    git(first, env, "remote", "add", "origin", remote);

    const published = await syncJson(first, env);
    expect(messages(published.pushed)).toEqual(["example: data repo"]);
    expect(published.pulled).toEqual([]);

    const second = await cloneOf(remote, env);
    await writeCompany(first, env, "acme-robotics", "Acme Robotics");
    await writeCompany(second, env, "globex-labs", "Globex Labs");

    const fromFirst = await syncJson(first, env);
    expect(messages(fromFirst.pulled)).toEqual([]);
    expect(messages(fromFirst.pushed)).toEqual(["add: acme-robotics"]);

    const result = await run(["sync", "--data-dir", second], env, TODAY);
    expect(result.exitCode).toBe(0);
    expect(
      scrub(result.stdout, { "data-dir": second }).replaceAll(SHA, "<sha>"),
    ).toMatchInlineSnapshot(`
      "dataRepo: <data-dir>
      remote: origin
      pulled[1]{commit,message}:
        <sha>,"add: acme-robotics"
      pushed[1]{commit,message}:
        <sha>,"add: globex-labs"
      help[1]: Run \`leadline\` to see what's due
      "
    `);

    const back = await syncJson(first, env);
    expect(messages(back.pulled)).toEqual(["add: globex-labs"]);
    expect(messages(back.pushed)).toEqual([]);

    const history = (dir: string) => git(dir, env, "log", "--format=%H %s");
    expect(history(first)).toBe(history(second));
    expect(history(remote)).toBe(history(first));
    expect(history(first).split("\n").filter(Boolean)).toHaveLength(3);
  });

  test("a second sync with nothing new says it's already in sync", async () => {
    const env = await testEnv();
    const dir = await exampleDataRepo();
    git(dir, env, "remote", "add", "origin", await bareRemote(env));
    await syncJson(dir, env);
    const before = snapshot(dir, env);

    const again = await run(["sync", "--data-dir", dir], env, TODAY);

    expect(again.exitCode).toBe(0);
    expect(scrub(again.stdout, { "data-dir": dir })).toMatchInlineSnapshot(`
      "dataRepo: <data-dir>
      remote: origin
      result: already in sync
      help[1]: Run \`leadline\` to see what's due
      "
    `);
    expect(snapshot(dir, env)).toEqual(before);
  });
});

describe("leadline sync refuses", () => {
  test("a Data repo with no remote, with a hint to add one", async () => {
    const dir = await exampleDataRepo();
    const env = await testEnv();
    const before = snapshot(dir, env);

    const result = await run(["sync", "--data-dir", dir], env, TODAY);

    expect(result.exitCode).toBe(1);
    expect(scrub(result.stdout, { "data-dir": dir })).toMatchInlineSnapshot(`
      "error: "The Data repo at <data-dir> has no Git remote, so there is nowhere to sync it with."
      help[1]: "Run \`git -C <data-dir> remote add origin <url>\` to add one, then \`leadline sync\` again"
      "
    `);
    expect(snapshot(dir, env)).toEqual(before);
  });

  test("uncommitted changes, naming the files", async () => {
    const env = await testEnv();
    const dir = await exampleDataRepo();
    git(dir, env, "remote", "add", "origin", await bareRemote(env));
    await appendFile(join(dir, "profile.toml"), "# an edit left uncommitted\n");
    await writeFile(
      join(dir, "companies", "initech.json"),
      '{"slug":"initech"}\n',
    );
    const before = snapshot(dir, env);

    const result = await run(["sync", "--data-dir", dir], env, TODAY);

    expect(result.exitCode).toBe(1);
    expect(scrub(result.stdout, { "data-dir": dir })).toMatchInlineSnapshot(`
      "error: "The Data repo at <data-dir> has uncommitted changes to companies/initech.json, profile.toml, and sync won't run over them, since every Leadline write commits."
      help[1]: "Run \`git -C <data-dir> status\` to see them, commit or discard them, then \`leadline sync\` again"
      "
    `);
    expect(snapshot(dir, env)).toEqual(before);
  });

  test("a rebase conflict, naming the Company files and aborting the rebase", async () => {
    const env = await testEnv();
    const remote = await bareRemote(env);
    const first = await exampleDataRepo();
    git(first, env, "remote", "add", "origin", remote);
    await writeCompany(first, env, "acme-robotics", "Acme Robotics");
    await syncJson(first, env);
    const second = await cloneOf(remote, env);

    await writeCompany(first, env, "acme-robotics", "Acme Robotics Inc");
    await writeCompany(first, env, "globex-labs", "Globex Labs");
    await syncJson(first, env);
    await writeCompany(second, env, "acme-robotics", "Acme Robotics Ltd");
    await writeCompany(second, env, "initech", "Initech");
    const before = snapshot(second, env);
    const file = join(second, "companies", "acme-robotics.json");
    const content = await readFile(file, "utf8");

    const result = await run(["sync", "--data-dir", second], env, TODAY);

    expect(result.exitCode).toBe(1);
    expect(scrub(result.stdout, { "data-dir": second })).toMatchInlineSnapshot(`
      "error: "This machine and the remote both changed companies/acme-robotics.json, so sync stopped and left the Data repo as it was."
      help[1]: "Run \`git -C <data-dir> pull --rebase origin main\` and resolve the conflict by hand, then \`leadline sync\` again"
      "
    `);
    expect(snapshot(second, env)).toEqual(before);
    expect(await readFile(file, "utf8")).toBe(content);
    expect(existsSync(join(second, ".git", "rebase-merge"))).toBe(false);
    expect(git(remote, env, "log", "--format=%s", "-1")).toBe(
      "add: globex-labs\n",
    );
  });
});
