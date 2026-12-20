// A Profile that a command reads is checked against its schema and its
// schemaVersion (ADR-0008). `init` reads the Profile of an existing Data repo.
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vitest";
import {
  EXAMPLE_TODAY,
  exampleDataRepo,
  testEnv,
} from "../../../examples/example-data-repo.ts";
import { run } from "../run.ts";

const TODAY = EXAMPLE_TODAY;

async function exampleWithProfile(
  edit: (profile: string) => string,
): Promise<string> {
  const dir = await exampleDataRepo();
  const file = join(dir, "profile.toml");
  await writeFile(file, edit(await readFile(file, "utf8")));
  return dir;
}

function scrub(stdout: string, dir: string): string {
  return stdout.replaceAll(dir, "<data-dir>");
}

test("a Profile with a schemaVersion newer than the code is refused, naming the file", async () => {
  const dir = await exampleWithProfile((profile) =>
    profile.replace("schemaVersion = 1", "schemaVersion = 2"),
  );
  const result = await run(["init", "--data-dir", dir], await testEnv(), TODAY);

  expect(result.exitCode).toBe(1);
  expect(scrub(result.stdout, dir)).toMatchInlineSnapshot(`
    "error: "<data-dir>/profile.toml has schemaVersion 2, but this Leadline reads only up to 1, so upgrade Leadline."
    help[1]: Run \`pnpm add --global @thp728/leadline@latest\` to upgrade Leadline
    "
  `);
  expect(
    execFileSync("git", ["-C", dir, "status", "--porcelain"], {
      encoding: "utf8",
    }),
  ).toBe(" M profile.toml\n");
});

test("a malformed Profile reports the field", async () => {
  const dir = await exampleWithProfile((profile) =>
    profile.replace("min = 5", 'min = "five"'),
  );
  const result = await run(
    ["init", "--data-dir", dir, "--json"],
    await testEnv(),
    TODAY,
  );

  expect(result.exitCode).toBe(1);
  expect(JSON.parse(scrub(result.stdout, dir))).toMatchInlineSnapshot(`
    {
      "error": "<data-dir>/profile.toml has a bad size.min: Invalid input: expected number, received string.",
      "help": [
        "Fix size.min in <data-dir>/profile.toml, then run the command again",
      ],
    }
  `);
});

test("a Criterion id is checked inside its table", async () => {
  const dir = await exampleWithProfile((profile) =>
    profile.replace('id = "stage"', 'id = "Stage Fit"'),
  );
  const result = await run(["init", "--data-dir", dir], await testEnv(), TODAY);

  expect(result.exitCode).toBe(1);
  expect(scrub(result.stdout, dir)).toContain("criteria[1].id");
});

test("a Profile that isn't valid TOML reports the line", async () => {
  const dir = await exampleWithProfile((profile) =>
    profile.replace("roles = [", "roles = "),
  );
  const result = await run(["init", "--data-dir", dir], await testEnv(), TODAY);

  expect(result.exitCode).toBe(1);
  expect(scrub(result.stdout, dir)).toMatch(
    /^error: "?<data-dir>\/profile\.toml isn't valid TOML at line \d+/,
  );
});
