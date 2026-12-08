// Writing Companies (ADR-0003): one commit per write, and a write whose commit
// fails leaves the Data repo exactly as it was.
import { execFileSync } from "node:child_process";
import { chmod, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  exampleDataRepo,
  testEnv,
} from "../../../examples/example-data-repo.ts";
import { addCompany, type Company } from "../../core/company.ts";
import { readCompanies, writeCompanies } from "../companies.ts";

function git(dir: string, ...args: string[]): string {
  return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" });
}

/** An edit to an existing Company and a new one, the two kinds of file a write touches. */
async function oneEditedOneNew(dir: string): Promise<Company[]> {
  const companies = await readCompanies({ dir });
  const [first] = companies;
  if (!first) throw new Error("the Example data repo has no Companies");
  const { company: added } = addCompany(companies, {
    name: "Acme Robotics",
    website: "acme.example",
    source: { source: "manual", url: null, fetchedAt: "2026-12-07T09:00:00Z" },
  });
  return [{ ...first, name: `${first.name} Renamed` }, added];
}

describe("writeCompanies when the commit fails", () => {
  test("leaves the Data repo as it was, then rethrows", async () => {
    const dir = await exampleDataRepo();
    const hook = join(dir, ".git", "hooks", "pre-commit");
    await writeFile(hook, "#!/bin/sh\necho 'refused by a hook' >&2\nexit 1\n");
    await chmod(hook, 0o755);
    const companies = await oneEditedOneNew(dir);
    const editedFile = join(dir, "companies", `${companies[0]?.slug}.json`);
    const before = await readFile(editedFile, "utf8");

    await expect(
      writeCompanies({ dir, env: await testEnv() }, companies, "add: test"),
    ).rejects.toThrow("refused by a hook");

    expect(git(dir, "status", "--porcelain", "--untracked-files=all")).toBe("");
    expect(await readFile(editedFile, "utf8")).toBe(before);
  });

  test("without a Git identity, says to set user.name and user.email", async () => {
    const dir = await exampleDataRepo();
    const env = await testEnv({
      GIT_AUTHOR_NAME: undefined,
      GIT_AUTHOR_EMAIL: undefined,
      GIT_COMMITTER_NAME: undefined,
      GIT_COMMITTER_EMAIL: undefined,
      // Stops Git guessing an identity from the machine's user and host name.
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "user.useConfigOnly",
      GIT_CONFIG_VALUE_0: "true",
    });

    const error = await writeCompanies(
      { dir, env },
      await oneEditedOneNew(dir),
      "add: test",
    ).catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      message: expect.stringMatching(/user\.name.*user\.email/),
      help: [expect.stringContaining("git config --global user.name")],
    });
    expect(git(dir, "status", "--porcelain", "--untracked-files=all")).toBe("");
  });
});
