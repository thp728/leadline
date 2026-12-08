// The home view, a bare `leadline` (ADR-0004): the header, what's due today,
// and help[] for choosing.
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  EXAMPLE_TODAY,
  exampleDataRepo,
  testEnv,
} from "../../../examples/example-data-repo.ts";
import { run } from "../run.ts";

/** The output with the bin's path, which depends on the checkout, replaced. */
function withoutBin(stdout: string): string {
  return stdout.replace(/^bin: .*$/m, "bin: <bin>");
}

describe("bare leadline on a Data repo", () => {
  test("shows overdue, due-today and returning parked items, oldest first", async () => {
    const dir = await exampleDataRepo();
    const result = await run(
      ["--data-dir", dir],
      await testEnv(),
      EXAMPLE_TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(withoutBin(result.stdout)).toMatchInlineSnapshot(`
      "bin: <bin>
      description: "Leadline tracks a job search in your own Data repo: which Companies to pursue, where each one stands, and what to do next."
      due[4]{slug,action,date,daysOverdue}:
        brightwater-health,follow up with Tomas on the scheduling pilot,2026-12-01,6
        kestrel-robotics,check the application portal for a reply,2026-12-04,3
        mossbank-energy,parked until 2026-12-05,2026-12-05,2
        lumen-forge,write the first message to the CTO about the dashboard rebuild,2026-12-07,0
      help[5]: Run \`leadline show <slug>\` to see where a due Opportunity stands,Run \`leadline next <slug> <action> --date <YYYY-MM-DD>\` to set its next one once it's done,Run \`leadline list --unjudged\` to see the Companies not yet judged,Run \`leadline list --verdict strong\` to choose which strong Companies to pursue,"Run \`leadline <command> --help\` to see a command's flags; the commands are add, import yc, init, judge, link, list, log, next, open, person add, probe, show, status, sync"
      "
    `);
  });

  test("says nothing is due when nothing is", async () => {
    const dir = await exampleDataRepo();
    // The day before the oldest Next action, 1 December.
    const result = await run(
      ["--data-dir", dir, "--json"],
      await testEnv(),
      "2026-11-30",
    );

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      due: [],
      empty: "Nothing is due today.",
    });
  });
});

describe("bare leadline on a first run, with no Data repo at the default location", () => {
  test("still prints the header, says why, and points to leadline init", async () => {
    const env = await testEnv();
    const result = await run([], env, EXAMPLE_TODAY);

    expect(result.exitCode).toBe(0);
    expect(
      withoutBin(result.stdout).replaceAll(env.HOME ?? "", "<home>"),
    ).toMatchInlineSnapshot(`
      "bin: <bin>
      description: "Leadline tracks a job search in your own Data repo: which Companies to pursue, where each one stands, and what to do next."
      dataRepo: "No Data repo at <home>/.leadline, the default location."
      help[3]: Run \`leadline init\` to create a Data repo there,Pass \`--data-dir <path>\` to use a Data repo elsewhere,"Run \`leadline <command> --help\` to see a command's flags; the commands are add, import yc, init, judge, link, list, log, next, open, person add, probe, show, status, sync"
      "
    `);
  });
});

describe("bare leadline with an explicit setting that isn't a Data repo exits 1 with the error document", () => {
  async function missingFolder(): Promise<string> {
    return join(await mkdtemp(join(tmpdir(), "leadline-")), "none");
  }

  async function withMachineConfig(toml: string): Promise<NodeJS.ProcessEnv> {
    const configHome = await mkdtemp(join(tmpdir(), "leadline-config-"));
    await mkdir(join(configHome, "leadline"));
    await writeFile(join(configHome, "leadline", "config.toml"), toml);
    return testEnv({ XDG_CONFIG_HOME: configHome });
  }

  test("--data-dir at a missing folder", async () => {
    const missing = await missingFolder();
    const result = await run(
      ["--data-dir", missing],
      await testEnv(),
      EXAMPLE_TODAY,
    );

    expect(result.exitCode).toBe(1);
    expect(
      result.stdout.replaceAll(missing, "<missing>"),
    ).toMatchInlineSnapshot(`
      "error: "--data-dir points to <missing>, which doesn't exist."
      help[2]: Run \`leadline init --data-dir <missing>\` to create a Data repo there,Pass \`--data-dir <path>\` to use a Data repo elsewhere
      "
    `);
  });

  test("--data-dir at a folder that isn't a Data repo", async () => {
    const other = await mkdtemp(join(tmpdir(), "leadline-other-"));
    await writeFile(join(other, "notes.txt"), "not a Data repo");
    const result = await run(
      ["--data-dir", other, "--json"],
      await testEnv(),
      EXAMPLE_TODAY,
    );

    expect(result.exitCode).toBe(1);
    expect(JSON.parse(result.stdout).error).toBe(
      `--data-dir points to ${other}, which isn't a Data repo: it needs profile.toml and a .git folder.`,
    );
  });

  test("LEADLINE_DATA_DIR at a missing folder", async () => {
    const missing = await missingFolder();
    const result = await run(
      ["--json"],
      await testEnv({ LEADLINE_DATA_DIR: missing }),
      EXAMPLE_TODAY,
    );

    expect(result.exitCode).toBe(1);
    expect(JSON.parse(result.stdout).error).toBe(
      `LEADLINE_DATA_DIR points to ${missing}, which doesn't exist.`,
    );
  });

  test("data_dir in the machine config at a missing folder", async () => {
    const missing = await missingFolder();
    const env = await withMachineConfig(`data_dir = "${missing}"\n`);
    const result = await run(["--json"], env, EXAMPLE_TODAY);

    expect(result.exitCode).toBe(1);
    expect(JSON.parse(result.stdout).error).toBe(
      `data_dir in ${join(env.XDG_CONFIG_HOME ?? "", "leadline", "config.toml")} points to ${missing}, which doesn't exist.`,
    );
  });

  test("a machine config that isn't valid TOML", async () => {
    const env = await withMachineConfig("data_dir = \n");
    const result = await run(["--json"], env, EXAMPLE_TODAY);

    expect(result.exitCode).toBe(1);
    expect(JSON.parse(result.stdout).error).toContain(
      `${join(env.XDG_CONFIG_HOME ?? "", "leadline", "config.toml")} isn't valid TOML`,
    );
  });
});
