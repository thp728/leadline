// The flags every command takes, `--data-dir`, `--json` and `--help` (ADR-0007):
// accepted before the command as well as after it, with the same result.
import { describe, expect, test } from "vitest";
import {
  EXAMPLE_TODAY,
  exampleDataRepo,
  testEnv,
} from "../../../examples/example-data-repo.ts";
import { run } from "../run.ts";

const TODAY = EXAMPLE_TODAY;

describe("a global flag before the command", () => {
  test("--data-dir before a one-word command works as it does after", async () => {
    const dir = await exampleDataRepo();
    const env = await testEnv();

    const before = await run(
      ["--data-dir", dir, "show", "northwind-ai"],
      env,
      TODAY,
    );
    const after = await run(
      ["show", "northwind-ai", "--data-dir", dir],
      env,
      TODAY,
    );

    expect(after.exitCode).toBe(0);
    expect(before).toEqual(after);
  });

  // `DIR` stands for a fresh Example data repo, one per run, so a write in one
  // run can't change what the other prints.
  test.each([
    [
      "--json, one-word command",
      ["--json", "show", "northwind-ai", "--data-dir", "DIR"],
      ["show", "northwind-ai", "--data-dir", "DIR", "--json"],
    ],
    ["--help, one-word command", ["--help", "show"], ["show", "--help"]],
    [
      "--json and --help, two-word command",
      ["--json", "import", "yc", "--help"],
      ["import", "yc", "--help", "--json"],
    ],
    [
      "--data-dir, two-word command",
      [
        "--data-dir",
        "DIR",
        "person",
        "add",
        "northwind-ai",
        "--name",
        "Ada Quill",
      ],
      [
        "person",
        "add",
        "northwind-ai",
        "--name",
        "Ada Quill",
        "--data-dir",
        "DIR",
      ],
    ],
    [
      "--data-dir=<path>, one-word command",
      ["--data-dir=DIR", "show", "northwind-ai"],
      ["show", "northwind-ai", "--data-dir=DIR"],
    ],
    [
      "every global flag, bare leadline",
      ["--json", "--data-dir", "DIR"],
      ["--data-dir", "DIR", "--json"],
    ],
  ])("%s", async (_case, before, after) => {
    const env = await testEnv();
    const withRepo = async (argv: string[]) => {
      const dir = await exampleDataRepo();
      return argv.map((word) => word.replace("DIR", dir));
    };

    const first = await run(await withRepo(before), env, TODAY);
    const second = await run(await withRepo(after), env, TODAY);

    expect(second.exitCode).toBe(0);
    expect(first.stdout.replaceAll(/leadline-example-\w+/g, "DIR")).toBe(
      second.stdout.replaceAll(/leadline-example-\w+/g, "DIR"),
    );
    expect(first.exitCode).toBe(second.exitCode);
  });
});

describe("where the Data repo comes from", () => {
  test("LEADLINE_DATA_DIR is used when --data-dir is in neither position", async () => {
    const dir = await exampleDataRepo();
    const env = await testEnv({ LEADLINE_DATA_DIR: dir });

    const result = await run(["--json", "show", "northwind-ai"], env, TODAY);

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ slug: "northwind-ai" });
  });

  test("--data-dir before the command beats LEADLINE_DATA_DIR", async () => {
    const dir = await exampleDataRepo();
    const env = await testEnv({ LEADLINE_DATA_DIR: "/no/such/leadline-repo" });

    const result = await run(
      ["--data-dir", dir, "--json", "show", "northwind-ai"],
      env,
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ slug: "northwind-ai" });
  });
});

describe("a flag given twice", () => {
  test.each([
    [
      "--data-dir before and after the command",
      ["--data-dir", "DIR", "show", "northwind-ai", "--data-dir", "DIR"],
    ],
    [
      "--data-dir twice after the command",
      ["show", "northwind-ai", "--data-dir", "DIR", "--data-dir", "DIR"],
    ],
    [
      "--json twice before the command",
      ["--json", "--json", "show", "northwind-ai", "--data-dir", "DIR"],
    ],
    [
      "a command's own flag twice",
      ["list", "--verdict", "strong", "--verdict", "no", "--data-dir", "DIR"],
    ],
  ])("is refused: %s", async (_case, argv) => {
    const dir = await exampleDataRepo();

    const result = await run(
      argv.map((word) => (word === "DIR" ? dir : word)),
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(2);
    expect(result.stdout).toMatch(/ got --[a-z-]+ twice; give it once\./);
  });

  test("names the flag in the error document", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      ["--data-dir", dir, "show", "northwind-ai", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(2);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: leadline show got --data-dir twice; give it once.
      help[1]: Run \`leadline show --help\` to see its flags
      "
    `);
  });

  test("a repeatable flag stays repeatable", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      [
        "judge",
        "northwind-ai",
        "--verdict",
        "maybe",
        "--reason",
        "ownership=owns ferry routing end to end",
        "--reason",
        "stage=a small team",
        "--reason",
        "team=strong engineers",
        "--data-dir",
        dir,
      ],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(0);
  });
});

describe("any other flag before the command", () => {
  test("a command's own flag is refused, saying it belongs after the command", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      ["--verdict", "strong", "list", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(2);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "--verdict belongs after \`list\`, as in \`leadline list --verdict\`; only --data-dir, --json and --help go before the command."
      help[1]: Run \`leadline list --help\` to see its flags
      "
    `);
  });

  test("a command's own flag written --flag=value is refused the same way", async () => {
    const result = await run(
      ["--verdict=strong", "list"],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(2);
    expect(result.stdout).toMatch(/^error: "--verdict belongs after `list`/);
  });

  test("an unknown flag is refused, naming it and the command", async () => {
    const dir = await exampleDataRepo();

    // Whether --bogus would take `value` is unknowable, so the command is the
    // first word that names one.
    const result = await run(
      ["--bogus", "value", "show", "northwind-ai", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(2);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "leadline show has no flag --bogus; it accepts --full, --data-dir, --json and --help."
      help[1]: Run \`leadline show --help\` to see its flags
      "
    `);
  });

  test("an unknown flag with no command is the home view's unknown flag", async () => {
    const result = await run(["--today"], await testEnv(), TODAY);

    expect(result.exitCode).toBe(2);
    expect(result.stdout).toMatch(
      /^error: "leadline has no flag --today; it accepts --data-dir, --json and --help\."/,
    );
  });
});
