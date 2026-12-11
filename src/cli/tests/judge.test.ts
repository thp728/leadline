import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  EXAMPLE_TODAY,
  exampleDataRepo,
  testEnv,
} from "../../../examples/example-data-repo.ts";
import { run } from "../run.ts";

const TODAY = EXAMPLE_TODAY;

function git(dir: string, ...args: string[]): string {
  return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" });
}

const JUDGE_QUILL = [
  "judge",
  "quill-labs",
  "--verdict",
  "strong",
  "--reason",
  "ownership=First engineer would own the editor",
  "--reason",
  "stage=unknown",
  "--reason",
  "team=Founders shipped two editors before",
];

describe("leadline judge", () => {
  test("writes the Verdict with a reason per Criterion and commits", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      [...JUDGE_QUILL, "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "company: quill-labs
      verdict: strong
      result: judged
      commit: "judge: quill-labs strong"
      help[2]: Run \`leadline show quill-labs\` to see its Verdict and reasons,Run \`leadline list --verdict strong\` to see every strong Company
      "
    `);
    const file = JSON.parse(
      await readFile(join(dir, "companies", "quill-labs.json"), "utf8"),
    );
    expect(file.verdict).toEqual({
      value: "strong",
      judgedOn: TODAY,
      reasons: {
        ownership: "First engineer would own the editor",
        stage: "unknown",
        team: "Founders shipped two editors before",
      },
    });
    expect(git(dir, "log", "-1", "--format=%s")).toBe(
      "judge: quill-labs strong\n",
    );
    expect(git(dir, "status", "--porcelain")).toBe("");
  });

  test("repeating it changes nothing and says so", async () => {
    const dir = await exampleDataRepo();
    const env = await testEnv();
    await run([...JUDGE_QUILL, "--data-dir", dir], env, TODAY);
    const head = git(dir, "rev-parse", "HEAD");

    const result = await run(
      [...JUDGE_QUILL, "--data-dir", dir],
      env,
      "2026-12-09",
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "company: quill-labs
      verdict: strong
      result: "already judged strong with these reasons, so nothing changed"
      help[2]: Run \`leadline show quill-labs\` to see its Verdict and reasons,Run \`leadline list --verdict strong\` to see every strong Company
      "
    `);
    expect(git(dir, "rev-parse", "HEAD")).toBe(head);
  });

  test("re-judging overwrites the Verdict and says what it replaced", async () => {
    const dir = await exampleDataRepo();
    const env = await testEnv();
    await run([...JUDGE_QUILL, "--data-dir", dir], env, TODAY);

    const result = await run(
      [
        ...JUDGE_QUILL.map((arg) => (arg === "strong" ? "maybe" : arg)),
        "--data-dir",
        dir,
      ],
      env,
      "2026-12-09",
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "company: quill-labs
      verdict: maybe
      result: "judged, replacing the strong Verdict of 2026-12-07"
      commit: "judge: quill-labs maybe"
      help[2]: Run \`leadline show quill-labs\` to see its Verdict and reasons,Run \`leadline list --verdict maybe\` to see every maybe Company
      "
    `);
    expect(git(dir, "log", "--format=%s")).toBe(
      "judge: quill-labs maybe\njudge: quill-labs strong\nexample: data repo\n",
    );
  });

  test("an unknown Criterion exits 1 and names the Profile's ids", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      [...JUDGE_QUILL, "--reason", "pay=unknown", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "--reason got \`pay\`, which isn't a Criterion in the Profile; its Criteria are ownership, stage and team."
      help[2]: "Run \`leadline judge quill-labs --verdict strong --reason ownership=<text> --reason stage=<text> --reason team=<text>\`, giving \`unknown\` where you don't know",Add a Criterion to profile.toml first if you want to judge on it
      "
    `);
    expect(git(dir, "status", "--porcelain")).toBe("");
  });

  test("a missing Criterion exits 1 and names the missing ids", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      [...JUDGE_QUILL.slice(0, 6), "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "A Verdict needs a reason for every Criterion, but got none for stage and team; give \`unknown\` where you don't know."
      help[1]: "Run \`leadline judge quill-labs --verdict strong --reason ownership=<text> --reason stage=<text> --reason team=<text>\`, giving \`unknown\` where you don't know"
      "
    `);
  });

  test("a Verdict other than strong, maybe or no exits 1", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      [
        ...JUDGE_QUILL.map((arg) => (arg === "strong" ? "great" : arg)),
        "--data-dir",
        dir,
      ],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "leadline judge got a bad verdict: Invalid option: expected one of \\"strong\\"|\\"maybe\\"|\\"no\\"."
      help[1]: Run \`leadline judge --help\` to see its flags
      "
    `);
  });

  test("an unknown slug exits 1 and points at list", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      [
        ...JUDGE_QUILL.map((arg) => (arg === "quill-labs" ? "zephyr" : arg)),
        "--data-dir",
        dir,
      ],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toContain("no Company `zephyr`");
  });
});
