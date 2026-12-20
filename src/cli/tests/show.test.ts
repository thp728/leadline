import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  EXAMPLE_TODAY,
  exampleDataRepo,
  testEnv,
} from "../../../examples/example-data-repo.ts";
import { run } from "../run.ts";

const TODAY = EXAMPLE_TODAY;

describe("leadline show", () => {
  test("prints every fact with its source and date, cutting long text with a --full hint", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      ["show", "northwind-ai", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "slug: northwind-ai
      name: Northwind AI
      website: "https://northwind.example"
      sources[1]{source,url,fetchedAt}:
        yc,"https://yc.example/companies/northwind-ai","2026-11-28T08:30:00.000Z"
      facts[4]{fact,value,source,url,fetchedAt}:
        batch,W26,yc,"https://yc.example/companies/northwind-ai","2026-11-28T08:30:00.000Z"
        teamSize,14,yc,"https://yc.example/companies/northwind-ai","2026-11-28T08:30:00.000Z"
        location,Port Avalon,yc,"https://yc.example/companies/northwind-ai","2026-11-28T08:30:00.000Z"
        oneLiner,"Northwind AI builds route planning for regional ferry operators: it reads tide tables, berth schedules and crew rosters, then proposes a day's sailings that a dispatcher can accept, edit or reject fro... (257 characters)",yc,"https://yc.example/companies/northwind-ai","2026-11-28T08:30:00.000Z"
      verdict: unjudged
      people: []
      opportunity: none
      help[3]: Run \`leadline show northwind-ai --full\` to see the full text,Run \`leadline judge northwind-ai --verdict strong|maybe|no --reason <criterion>=<text>\` to judge it,Run \`leadline list\` to see every Company
      "
    `);
  });

  test("--full prints long text whole", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      ["show", "northwind-ai", "--full", "--json", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    const { facts, help } = JSON.parse(result.stdout);
    const oneLiner = facts.find(
      ({ fact }: { fact: string }) => fact === "oneLiner",
    );
    expect(oneLiner.value).toHaveLength(257);
    expect(oneLiner.value).toMatch(/in plain words\.$/);
    expect(help.join("\n")).not.toContain("--full");
  });

  test("a Company with no facts says it has none", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      ["show", "quill-labs", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "slug: quill-labs
      name: Quill Labs
      website: "https://quill.example"
      sources[1]{source,url,fetchedAt}:
        manual,null,"2026-12-01T10:00:00.000Z"
      facts: []
      verdict: unjudged
      people: []
      opportunity: none
      help[2]: Run \`leadline judge quill-labs --verdict strong|maybe|no --reason <criterion>=<text>\` to judge it,Run \`leadline list\` to see every Company
      "
    `);
  });

  test("prints the Verdict, the day judged and each Criterion's reason", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      ["show", "harbor-signal", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "slug: harbor-signal
      name: Harbor Signal
      website: "https://harbor-signal.example"
      sources[1]{source,url,fetchedAt}:
        manual,null,"2026-11-30T09:15:00.000Z"
      facts: []
      verdict:
        value: strong
        judgedOn: 2026-12-02
        reasons[3]{criterion,reason}:
          ownership,The first product engineer would own the alerting pipeline
          stage,unknown
          team,Both founders built harbour telemetry for a decade
      people: []
      opportunity: none
      help[1]: Run \`leadline list\` to see every Company
      "
    `);
  });

  test("an unknown slug exits 1 and points at list", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      ["show", "../profile", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: The Data repo has no Company \`../profile\`.
      help[1]: Run \`leadline list\` to see every Company's slug
      "
    `);
  });

  test("refuses a Company file with a newer schemaVersion, naming the file", async () => {
    const dir = await exampleDataRepo();
    const file = join(dir, "companies", "quill-labs.json");
    const company = JSON.parse(await readFile(file, "utf8"));
    await writeFile(file, JSON.stringify({ ...company, schemaVersion: 2 }));

    const result = await run(
      ["show", "quill-labs", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout.replaceAll(dir, "<data-dir>")).toMatchInlineSnapshot(`
      "error: "<data-dir>/companies/quill-labs.json has schemaVersion 2, but this Leadline reads only up to 1, so upgrade Leadline."
      help[1]: Run \`pnpm add --global @thp728/leadline@latest\` to upgrade Leadline
      "
    `);
  });
});
