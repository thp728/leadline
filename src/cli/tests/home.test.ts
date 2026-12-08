// The home view, a bare `leadline` (ADR-0004): the header, what's due today,
// and help[] for choosing.
import { mkdtemp } from "node:fs/promises";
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
      help[5]: Run \`leadline show <slug>\` to see where a due Opportunity stands,Run \`leadline next <slug> <action> --date <YYYY-MM-DD>\` to set its next one once it's done,Run \`leadline list --unjudged\` to see the Companies not yet judged,Run \`leadline list --verdict strong\` to choose which strong Companies to pursue,"Run \`leadline <command> --help\` to see a command's flags; the commands are add, import, init, judge, link, list, log, next, open, person, probe, show, status, sync"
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

describe("bare leadline with no Data repo", () => {
  test("still prints the header, says why, and points to leadline init", async () => {
    const missing = join(await mkdtemp(join(tmpdir(), "leadline-")), "none");
    const result = await run(
      ["--data-dir", missing],
      await testEnv(),
      EXAMPLE_TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(
      withoutBin(result.stdout).replaceAll(missing, "<missing>"),
    ).toMatchInlineSnapshot(`
        "bin: <bin>
        description: "Leadline tracks a job search in your own Data repo: which Companies to pursue, where each one stands, and what to do next."
        dataRepo: "--data-dir points to <missing>, which doesn't exist."
        help[3]: Run \`leadline init --data-dir <missing>\` to create a Data repo there,Pass \`--data-dir <path>\` to use a Data repo elsewhere,"Run \`leadline <command> --help\` to see a command's flags; the commands are add, import, init, judge, link, list, log, next, open, person, probe, show, status, sync"
        "
      `);
  });
});
