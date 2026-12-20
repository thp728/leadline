import { mkdtemp, writeFile } from "node:fs/promises";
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
      "total: 18 of 18
      companies[18]{slug,name,verdict,status}:
        brightwater-health,Brightwater Health,maybe,reached
        copperline-freight,Copperline Freight,maybe,parked
        driftwood-analytics,Driftwood Analytics,no,"-"
        fernhollow-studio,Fernhollow Studio,maybe,"-"
        glasswing-data,Glasswing Data,strong,offer
        hanami-labs,Hanami 花見 Labs,maybe,talking
        harbor-loom,Harbor Loom,unjudged,talking
        harbor-signal,Harbor Signal,strong,"-"
        ironbark-security,Ironbark Security,no,"-"
        kestrel-robotics,Kestrel Robotics,strong,reached
        lumen-forge,Lumen Forge,strong,open
        moorland-maps,Moorland Maps,strong,"-"
        mossbank-energy,Mossbank Energy,maybe,parked
        northwind-ai,Northwind AI,unjudged,"-"
        orbital-pantry,Orbital Pantry,strong,interviewing
        quill-labs,Quill Labs,unjudged,"-"
        saltmarsh-bio,Saltmarsh Bio,strong,"-"
        tallow-systems,Tallow Systems,unjudged,"-"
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
            "name": "Brightwater Health",
            "slug": "brightwater-health",
            "status": "reached",
            "verdict": "maybe",
          },
          {
            "name": "Copperline Freight",
            "slug": "copperline-freight",
            "status": "parked",
            "verdict": "maybe",
          },
          {
            "name": "Driftwood Analytics",
            "slug": "driftwood-analytics",
            "status": "-",
            "verdict": "no",
          },
          {
            "name": "Fernhollow Studio",
            "slug": "fernhollow-studio",
            "status": "-",
            "verdict": "maybe",
          },
          {
            "name": "Glasswing Data",
            "slug": "glasswing-data",
            "status": "offer",
            "verdict": "strong",
          },
          {
            "name": "Hanami 花見 Labs",
            "slug": "hanami-labs",
            "status": "talking",
            "verdict": "maybe",
          },
          {
            "name": "Harbor Loom",
            "slug": "harbor-loom",
            "status": "talking",
            "verdict": "unjudged",
          },
          {
            "name": "Harbor Signal",
            "slug": "harbor-signal",
            "status": "-",
            "verdict": "strong",
          },
          {
            "name": "Ironbark Security",
            "slug": "ironbark-security",
            "status": "-",
            "verdict": "no",
          },
          {
            "name": "Kestrel Robotics",
            "slug": "kestrel-robotics",
            "status": "reached",
            "verdict": "strong",
          },
          {
            "name": "Lumen Forge",
            "slug": "lumen-forge",
            "status": "open",
            "verdict": "strong",
          },
          {
            "name": "Moorland Maps",
            "slug": "moorland-maps",
            "status": "-",
            "verdict": "strong",
          },
          {
            "name": "Mossbank Energy",
            "slug": "mossbank-energy",
            "status": "parked",
            "verdict": "maybe",
          },
          {
            "name": "Northwind AI",
            "slug": "northwind-ai",
            "status": "-",
            "verdict": "unjudged",
          },
          {
            "name": "Orbital Pantry",
            "slug": "orbital-pantry",
            "status": "interviewing",
            "verdict": "strong",
          },
          {
            "name": "Quill Labs",
            "slug": "quill-labs",
            "status": "-",
            "verdict": "unjudged",
          },
          {
            "name": "Saltmarsh Bio",
            "slug": "saltmarsh-bio",
            "status": "-",
            "verdict": "strong",
          },
          {
            "name": "Tallow Systems",
            "slug": "tallow-systems",
            "status": "-",
            "verdict": "unjudged",
          },
        ],
        "help": [
          "Run \`leadline show <slug>\` to see a Company's facts and sources",
          "Run \`leadline list --fields <field,...>\` to add columns, such as website or a fact name",
        ],
        "total": "18 of 18",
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
      "total: 18 of 18
      companies[18]{slug,name,verdict,status,website,teamSize,batch}:
        brightwater-health,Brightwater Health,maybe,reached,"https://brightwater.example","-","-"
        copperline-freight,Copperline Freight,maybe,parked,"https://copperline.example","-","-"
        driftwood-analytics,Driftwood Analytics,no,"-","https://driftwood.example","-","-"
        fernhollow-studio,Fernhollow Studio,maybe,"-","https://fernhollow.example","-","-"
        glasswing-data,Glasswing Data,strong,offer,"https://glasswing.example",21,W25
        hanami-labs,Hanami 花見 Labs,maybe,talking,"https://hanami-labs.example","-","-"
        harbor-loom,Harbor Loom,unjudged,talking,"https://harborloom.example","-","-"
        harbor-signal,Harbor Signal,strong,"-","https://harbor-signal.example","-","-"
        ironbark-security,Ironbark Security,no,"-","https://ironbark.example",900,"-"
        kestrel-robotics,Kestrel Robotics,strong,reached,"https://kestrel-robotics.example",32,S25
        lumen-forge,Lumen Forge,strong,open,"https://lumenforge.example",9,"-"
        moorland-maps,Moorland Maps,strong,"-","https://moorland-maps.example","-","-"
        mossbank-energy,Mossbank Energy,maybe,parked,"https://mossbank.example","-","-"
        northwind-ai,Northwind AI,unjudged,"-","https://northwind.example",14,W26
        orbital-pantry,Orbital Pantry,strong,interviewing,"https://orbitalpantry.example","-","-"
        quill-labs,Quill Labs,unjudged,"-","https://quill.example","-","-"
        saltmarsh-bio,Saltmarsh Bio,strong,"-","https://saltmarsh.example","-","-"
        tallow-systems,Tallow Systems,unjudged,"-","https://tallow.example",4,F26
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
      "error: "--fields got \`headcount\`, which no Company has as a field or fact; the fields are schemaVersion, slug, name, website, domain, sources, facts, roles, probes, verdict, people, opportunities, and the facts are batch, location, oneLiner, stage, teamSize."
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

  test("--verdict shows only the Companies with that Verdict, with the total", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      ["list", "--verdict", "strong", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "total: 7 of 18
      companies[7]{slug,name,verdict,status}:
        glasswing-data,Glasswing Data,strong,offer
        harbor-signal,Harbor Signal,strong,"-"
        kestrel-robotics,Kestrel Robotics,strong,reached
        lumen-forge,Lumen Forge,strong,open
        moorland-maps,Moorland Maps,strong,"-"
        orbital-pantry,Orbital Pantry,strong,interviewing
        saltmarsh-bio,Saltmarsh Bio,strong,"-"
      help[2]: Run \`leadline show <slug>\` to see a Company's facts and sources,"Run \`leadline list --fields <field,...>\` to add columns, such as website or a fact name"
      "
    `);
  });

  test("--unjudged shows only the Companies with no Verdict, with the total", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      ["list", "--unjudged", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "total: 4 of 18
      companies[4]{slug,name,verdict,status}:
        harbor-loom,Harbor Loom,unjudged,talking
        northwind-ai,Northwind AI,unjudged,"-"
        quill-labs,Quill Labs,unjudged,"-"
        tallow-systems,Tallow Systems,unjudged,"-"
      help[3]: Run \`leadline show <slug>\` to see a Company's facts and sources,Run \`leadline judge <slug> --verdict strong|maybe|no --reason <criterion>=<text>\` to judge one,"Run \`leadline list --fields <field,...>\` to add columns, such as website or a fact name"
      "
    `);
  });

  test("a Verdict filter that matches nothing says so", async () => {
    // The Example data repo has every Verdict, so this starts from a new Data repo.
    const dir = join(await mkdtemp(join(tmpdir(), "leadline-list-")), "data");
    const env = await testEnv();
    await run(["init", "--data-dir", dir], env, TODAY);
    await run(
      [
        "add",
        "Orbit Kettle",
        "--website",
        "orbitkettle.example",
        "--data-dir",
        dir,
      ],
      env,
      TODAY,
    );

    const result = await run(
      ["list", "--verdict", "no", "--data-dir", dir],
      env,
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "total: 0 of 1
      companies: []
      empty: No Company has a no Verdict.
      help[1]: Run \`leadline list\` to see every Company
      "
    `);
  });

  test("--verdict and --unjudged together are refused", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      ["list", "--verdict", "strong", "--unjudged", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "--verdict and --unjudged contradict each other, since an unjudged Company has no Verdict; give one."
      help[2]: Run \`leadline list --verdict strong\` to see the strong Companies,Run \`leadline list --unjudged\` to see the Companies not yet judged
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
      help[1]: Run \`pnpm add --global @thp728/leadline@latest\` to upgrade Leadline
      "
    `);
  });
});
