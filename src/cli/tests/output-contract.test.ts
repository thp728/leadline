// The CLI's output contract (ADR-0004): TOON by default, the same content as
// JSON, the error document for exit 1 and 2, `--help`, and the home view.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import {
  EXAMPLE_TODAY,
  exampleDataRepo,
  testEnv,
} from "../../../examples/example-data-repo.ts";
import { run } from "../run.ts";

const TODAY = EXAMPLE_TODAY;
const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url)).replace(
  /\/$/,
  "",
);

describe("bare leadline", () => {
  // What's due and help[] are pinned in home.test.ts.
  test("starts with the executable path with ~ and a description", async () => {
    // HOME is the code repo, so the bin's path shows as ~/src/leadline.ts.
    const dir = await exampleDataRepo();
    const env = await testEnv({ HOME: REPO_ROOT });
    const result = await run(["--data-dir", dir], env, TODAY);

    expect(result.exitCode).toBe(0);
    expect(result.stdout.split("\n").slice(0, 2)).toEqual([
      "bin: ~/src/leadline.ts",
      'description: "Leadline tracks a job search in your own Data repo: which Companies to pursue, where each one stands, and what to do next."',
    ]);
  });

  test("gives the same content as JSON", async () => {
    const dir = await exampleDataRepo();
    const env = await testEnv({ HOME: REPO_ROOT });
    const result = await run(["--data-dir", dir, "--json"], env, TODAY);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "{
        "bin": "~/src/leadline.ts",
        "description": "Leadline tracks a job search in your own Data repo: which Companies to pursue, where each one stands, and what to do next.",
        "due": [
          {
            "slug": "brightwater-health",
            "action": "follow up with Tomas on the scheduling pilot",
            "date": "2026-12-01",
            "daysOverdue": 6
          },
          {
            "slug": "kestrel-robotics",
            "action": "check the application portal for a reply",
            "date": "2026-12-04",
            "daysOverdue": 3
          },
          {
            "slug": "mossbank-energy",
            "action": "parked until 2026-12-05",
            "date": "2026-12-05",
            "daysOverdue": 2
          },
          {
            "slug": "lumen-forge",
            "action": "write the first message to the CTO about the dashboard rebuild",
            "date": "2026-12-07",
            "daysOverdue": 0
          }
        ],
        "help": [
          "Run \`leadline show <slug>\` to see where a due Opportunity stands",
          "Run \`leadline next <slug> <action> --date <YYYY-MM-DD>\` to set its next one once it's done",
          "Run \`leadline list --unjudged\` to see the Companies not yet judged",
          "Run \`leadline list --verdict strong\` to choose which strong Companies to pursue",
          "Run \`leadline <command> --help\` to see a command's flags; the commands are add, import yc, init, judge, link, list, log, next, open, person add, probe, show, status, sync"
        ]
      }
      "
    `);
  });

  test("--version prints the package version", async () => {
    const result = await run(["--version"], await testEnv(), TODAY);

    // Read rather than written out, so a release's version bump needs no test edit.
    const { version } = JSON.parse(
      readFileSync(`${REPO_ROOT}/package.json`, "utf8"),
    ) as { version: string };
    expect(result).toEqual({ stdout: `${version}\n`, exitCode: 0 });
  });
});

describe("unknown commands and flags exit 2 with the error document", () => {
  test("an unknown flag names the flag and lists the flags the command accepts", async () => {
    const dir = await exampleDataRepo();
    const result = await run(
      ["init", "--data-dir", dir, "--bogus"],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(2);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "leadline init has no flag --bogus; it accepts --data-dir, --json and --help."
      help[1]: Run \`leadline init --help\` to see its flags
      "
    `);
  });

  test("with --json the error document is JSON", async () => {
    const result = await run(
      ["init", "--bogus", "--json"],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(2);
    expect(JSON.parse(result.stdout)).toMatchInlineSnapshot(`
      {
        "error": "leadline init has no flag --bogus; it accepts --data-dir, --json and --help.",
        "help": [
          "Run \`leadline init --help\` to see its flags",
        ],
      }
    `);
  });

  test("an unknown command lists the commands", async () => {
    const result = await run(["bogus"], await testEnv(), TODAY);

    expect(result.exitCode).toBe(2);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "leadline has no command \`bogus\`; its commands are add, import yc, init, judge, link, list, log, next, open, person add, probe, show, status and sync."
      help[14]: Run \`leadline add <name> --website <url>\` to add a Company,Run \`leadline import yc\` to import Companies from the YC directory that fit your Profile,Run \`leadline init\` to create a Data repo with a starting Profile,Run \`leadline judge <slug> --verdict strong|maybe|no --reason <criterion>=<text>\` to judge a Company,Run \`leadline link <slug> --label <label> --url <url-or-path>\` to point an Opportunity at something kept elsewhere,Run \`leadline list\` to see every Company,Run \`leadline log <slug> <kind>\` to record a Move on an Opportunity,Run \`leadline next <slug> <action> --date <YYYY-MM-DD>\` to set an Opportunity's Next action,Run \`leadline open <slug>\` to pursue a Company,Run \`leadline person add <slug> --name <name>\` to add someone at a Company,Run \`leadline probe <slug>\` to find a Company's job board and open roles,Run \`leadline show <slug>\` to see a Company's facts and sources,Run \`leadline status <slug> <status>\` to move an Opportunity on,Run \`leadline sync\` to share the Data repo with your other machines through its Git remote
      "
    `);
  });

  test("an argument a command doesn't take", async () => {
    const result = await run(["init", "extra"], await testEnv(), TODAY);

    expect(result.exitCode).toBe(2);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "leadline init takes no arguments, but got \`extra\`."
      help[1]: Run \`leadline init --help\` to see its flags
      "
    `);
  });

  test("a flag missing its value", async () => {
    const result = await run(["init", "--data-dir"], await testEnv(), TODAY);

    expect(result.exitCode).toBe(2);
    expect(result.stdout).toMatch(/^error: /);
  });
});

describe("--help", () => {
  test("gives a usage line, one line per flag and an example, in under 15 lines", async () => {
    const result = await run(["init", "--help"], await testEnv(), TODAY);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "usage: "leadline init [--data-dir <path>]"
      flags[3]{flag,does}:
        "--data-dir <path>",Use the Data repo in this folder
        "--json",Print JSON instead of TOON
        "--help",Show this help
      example: leadline init --data-dir ~/job-search
      "
    `);
    expect(result.stdout.trimEnd().split("\n").length).toBeLessThan(15);
  });

  test("the home view has one too", async () => {
    const result = await run(["--help"], await testEnv(), TODAY);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('usage: "leadline [--data-dir <path>]"');
  });
});
