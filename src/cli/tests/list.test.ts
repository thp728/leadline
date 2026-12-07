import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  exampleDataRepo,
  testEnv,
} from "../../../examples/example-data-repo.ts";
import { run } from "../run.ts";

const TODAY = "2026-12-07";

describe("leadline list", () => {
  test("shows each Company's slug, name, Verdict and open Opportunity's Status, with the total", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      ["list", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "total: 3 of 3
      companies[3]{slug,name,verdict,status}:
        harbor-loom,Harbor Loom,unjudged,talking
        northwind-ai,Northwind AI,unjudged,"-"
        quill-labs,Quill Labs,unjudged,"-"
      help[2]: Run \`leadline show <slug>\` to see a Company's facts and sources,"Run \`leadline list --fields <field,...>\` to add columns, such as website or a fact name"
      "
    `);
  });

  test("gives the same content as JSON", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      ["list", "--json", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(JSON.parse(result.stdout)).toMatchInlineSnapshot(`
      {
        "companies": [
          {
            "name": "Harbor Loom",
            "slug": "harbor-loom",
            "status": "talking",
            "verdict": "unjudged",
          },
          {
            "name": "Northwind AI",
            "slug": "northwind-ai",
            "status": "-",
            "verdict": "unjudged",
          },
          {
            "name": "Quill Labs",
            "slug": "quill-labs",
            "status": "-",
            "verdict": "unjudged",
          },
        ],
        "help": [
          "Run \`leadline show <slug>\` to see a Company's facts and sources",
          "Run \`leadline list --fields <field,...>\` to add columns, such as website or a fact name",
        ],
        "total": "3 of 3",
      }
    `);
  });

  test("--fields adds top-level fields and facts, with - where a Company lacks one", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      ["list", "--fields", "website,teamSize,batch", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "total: 3 of 3
      companies[3]{slug,name,verdict,status,website,teamSize,batch}:
        harbor-loom,Harbor Loom,unjudged,talking,"https://harborloom.example","-","-"
        northwind-ai,Northwind AI,unjudged,"-","https://northwind.example",14,W26
        quill-labs,Quill Labs,unjudged,"-","https://quill.example","-","-"
      help[2]: Run \`leadline show <slug>\` to see a Company's facts and sources,"Run \`leadline list --fields <field,...>\` to add columns, such as website or a fact name"
      "
    `);
  });

  test("--fields refuses a name that is neither a field nor any Company's fact", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      ["list", "--fields", "website,headcount", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "--fields got \`headcount\`, which no Company has as a field or fact; the fields are schemaVersion, slug, name, website, domain, sources, facts, roles, probes, verdict, people, opportunities, and the facts are batch, location, oneLiner, teamSize."
      help[1]: Run \`leadline list --fields website\` to add a field to the list
      "
    `);
  });

  test("says so explicitly when the Data repo has no Companies", async () => {
    const dir = join(await mkdtemp(join(tmpdir(), "leadline-list-")), "data");
    const env = await testEnv();
    await run(["init", "--data-dir", dir], env, TODAY);

    const result = await run(["list", "--data-dir", dir], env, TODAY);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "total: 0 of 0
      companies: []
      empty: The Data repo has no Companies yet.
      help[1]: Run \`leadline add <name> --website <url>\` to add a Company
      "
    `);
  });

  test("refuses a Company file with a newer schemaVersion, naming the file", async () => {
    const dir = await exampleDataRepo();
    await writeFile(
      join(dir, "companies", "zephyr.json"),
      JSON.stringify({ schemaVersion: 2, slug: "zephyr" }),
    );

    const result = await run(
      ["list", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout.replaceAll(dir, "<data-dir>")).toMatchInlineSnapshot(`
      "error: "<data-dir>/companies/zephyr.json has schemaVersion 2, but this Leadline reads only up to 1, so upgrade Leadline."
      help[1]: Run \`pnpm add --global leadline@latest\` to upgrade Leadline
      "
    `);
  });
});
