import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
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

async function freshFolder(): Promise<string> {
  return join(await mkdtemp(join(tmpdir(), "leadline-init-")), "data");
}

/** Replaces a temp folder in output with a stable placeholder. */
function scrub(stdout: string, dir: string): string {
  return stdout.replaceAll(dir, "<data-dir>");
}

function git(dir: string, ...args: string[]): string {
  return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" });
}

describe("leadline init", () => {
  test("creates a Data repo with a Profile, companies/ and a first commit", async () => {
    const dir = await freshFolder();
    const result = await run(
      ["init", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(scrub(result.stdout, dir)).toMatchInlineSnapshot(`
      "dataRepo: <data-dir>
      result: created profile.toml and companies/
      commit: "init: data repo"
      help[2]: "Edit <data-dir>/profile.toml to describe your search: roles, size, locations and Criteria","Pass \`--data-dir <data-dir>\` to every command, or set LEADLINE_DATA_DIR to it"
      "
    `);
    expect((await readdir(dir)).sort()).toEqual([
      ".git",
      "companies",
      "profile.toml",
    ]);
    expect(git(dir, "log", "--format=%s")).toBe("init: data repo\n");
    expect(git(dir, "status", "--porcelain")).toBe("");
  });

  test("running it again changes nothing and says so", async () => {
    const dir = await freshFolder();
    const env = await testEnv();
    await run(["init", "--data-dir", dir], env, TODAY);
    const profile = await readFile(join(dir, "profile.toml"), "utf8");

    const again = await run(["init", "--data-dir", dir], env, TODAY);

    expect(again.exitCode).toBe(0);
    expect(scrub(again.stdout, dir)).toMatchInlineSnapshot(`
      "dataRepo: <data-dir>
      result: "already a Data repo with a valid Profile, so nothing changed"
      help[2]: "Edit <data-dir>/profile.toml to describe your search: roles, size, locations and Criteria","Pass \`--data-dir <data-dir>\` to every command, or set LEADLINE_DATA_DIR to it"
      "
    `);
    expect(await readFile(join(dir, "profile.toml"), "utf8")).toBe(profile);
    expect(git(dir, "log", "--format=%s")).toBe("init: data repo\n");
  });

  test("creates it where LEADLINE_DATA_DIR points when --data-dir is absent", async () => {
    const dir = await freshFolder();
    const result = await run(
      ["init"],
      await testEnv({ LEADLINE_DATA_DIR: dir }),
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(scrub(result.stdout, dir)).toMatchInlineSnapshot(`
      "dataRepo: <data-dir>
      result: created profile.toml and companies/
      commit: "init: data repo"
      help[1]: "Edit <data-dir>/profile.toml to describe your search: roles, size, locations and Criteria"
      "
    `);
    expect(git(dir, "log", "--format=%s")).toBe("init: data repo\n");
  });

  test("leaves the Example data repo unchanged", async () => {
    const dir = await exampleDataRepo();
    const result = await run(
      ["init", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(scrub(result.stdout, dir)).toContain("nothing changed");
    expect(git(dir, "log", "--format=%s")).toBe("example: data repo\n");
  });

  test("refuses a non-empty folder that isn't a Data repo, naming it", async () => {
    const dir = await mkdtemp(join(tmpdir(), "leadline-init-"));
    await writeFile(join(dir, "notes.txt"), "not a Data repo\n");

    const result = await run(
      ["init", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(1);
    expect(scrub(result.stdout, dir)).toMatchInlineSnapshot(`
      "error: "<data-dir> isn't empty and isn't a Data repo, so init won't write there."
      help[1]: Run \`leadline init --data-dir <new-folder>\` to create a Data repo in a new folder
      "
    `);
    expect(await readdir(dir)).toEqual(["notes.txt"]);
  });

  test("writes a starting Profile with a comment on every field", async () => {
    const dir = await freshFolder();
    const env = await testEnv();
    await run(["init", "--data-dir", dir], env, TODAY);

    expect(
      await readFile(join(dir, "profile.toml"), "utf8"),
    ).toMatchInlineSnapshot(`
      "# Your Leadline Profile: what you are looking for. Leadline reads it on every
      # run, so edit it to describe your own search. Lines starting with # are comments.

      # The version of this file's format. Leadline sets it; leave it as it is.
      schemaVersion = 1

      # The job titles you are targeting. probe, show and list mark the open roles that
      # match one. The YC import doesn't use them: it filters on size, locations and hiring.
      roles = ["Your target role", "Another role you would take"]

      # The company headcount you want, from min to max people inclusive.
      size = { min = 10, max = 200 }

      # Where you can work: cities, regions or "Remote".
      locations = ["Your city", "Remote"]

      # Criteria: the questions a Verdict answers, one reason per Criterion. Each needs
      # an id (lowercase letters, digits and dashes; keep it once Verdicts use it) and
      # a question. Replace these three examples with your own.
      [[criteria]]
      id = "ownership"
      question = "Would the role own a real problem end to end?"

      [[criteria]]
      id = "stage"
      question = "Is the company at a stage worth joining now?"

      [[criteria]]
      id = "team"
      question = "Would I learn from the people I'd work with?"
      "
    `);
  });
});
