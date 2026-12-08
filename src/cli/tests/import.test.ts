// `leadline import yc` (ADR-0004): Companies from the YC directory, filtered by
// the Profile, each through the same `add`, in one commit per run. Every test
// injects fetch, so nothing here reaches the network.
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  EXAMPLE_TODAY,
  exampleDataRepo,
  testEnv,
} from "../../../examples/example-data-repo.ts";
import { fakeWeb } from "../../../examples/fake-web.ts";
import type { Company } from "../../core/company.ts";
import { YC_HIRING_URL } from "../../sources/yc.ts";
import { run } from "../run.ts";
import { YC_DIRECTORY, ycWeb } from "./yc-directory.ts";

const TODAY = EXAMPLE_TODAY;
const NOW = "2026-12-07T09:00:00.000Z";

function git(dir: string, ...args: string[]): string {
  return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" });
}

async function companyFile(dir: string, slug: string): Promise<Company> {
  return JSON.parse(
    await readFile(join(dir, "companies", `${slug}.json`), "utf8"),
  );
}

describe("leadline import yc", () => {
  test("imports the hiring Companies that pass the Profile's filters, in one commit", async () => {
    const dir = await exampleDataRepo();
    const web = ycWeb();

    const result = await run(
      ["import", "yc", "--data-dir", dir],
      await testEnv(),
      TODAY,
      { fetch: web.fetch },
    );

    expect(result.exitCode).toBe(0);
    expect(web.requested).toEqual([
      "https://yc-oss.github.io/api/companies/hiring.json",
    ]);
    expect(result.stdout).toMatchInlineSnapshot(`
      "read: 7
      added[2]{company,name}:
        lanternfish-labs,Lanternfish Labs
        orbit-kettle,Orbit Kettle
      present: 2
      updated[1]: quill-labs
      filteredOut: 3
      overLimit: 0
      commit: "import yc: 2 added, 1 updated"
      help[2]: Run \`leadline show lanternfish-labs\` to see a Company's facts and sources,Run \`leadline list\` to see every Company
      "
    `);
    expect(git(dir, "log", "--format=%s")).toBe(
      "import yc: 2 added, 1 updated\nexample: data repo\n",
    );
    expect(git(dir, "status", "--porcelain")).toBe("");
  });

  test("every fact written carries source yc, the Company's YC page and the fetch time", async () => {
    const dir = await exampleDataRepo();
    await run(["import", "yc", "--data-dir", dir], await testEnv(), TODAY, {
      fetch: ycWeb().fetch,
      now: NOW,
    });

    const lanternfish = await companyFile(dir, "lanternfish-labs");
    const from = {
      source: "yc",
      url: "https://www.ycombinator.com/companies/lanternfish-labs",
      fetchedAt: NOW,
    };
    expect(lanternfish.sources).toEqual([from]);
    expect(lanternfish.facts).toEqual({
      batch: { value: "Fall 2026", ...from },
      teamSize: { value: 12, ...from },
      stage: { value: "Early", ...from },
      location: { value: "Port Avalon; Westmarch", ...from },
      oneLiner: {
        value: "Inventory forecasts for harbour chandleries.",
        ...from,
      },
    });

    // No stage in the directory, so no stage fact; no url, so the page is built from the slug.
    const orbit = await companyFile(dir, "orbit-kettle");
    expect(Object.keys(orbit.facts)).toEqual([
      "batch",
      "teamSize",
      "location",
      "oneLiner",
    ]);
    expect(orbit.facts.batch?.url).toBe(
      "https://www.ycombinator.com/companies/orbit-kettle",
    );
  });

  test("a Company already added by domain is counted as present, keeping its facts and adding new ones", async () => {
    const dir = await exampleDataRepo();
    const northwind = await readFile(
      join(dir, "companies", "northwind-ai.json"),
      "utf8",
    );

    await run(["import", "yc", "--data-dir", dir], await testEnv(), TODAY, {
      fetch: ycWeb().fetch,
    });

    // Already from yc with these facts: untouched.
    expect(
      await readFile(join(dir, "companies", "northwind-ai.json"), "utf8"),
    ).toBe(northwind);
    // Added by hand: keeps its slug and manual source, and gains yc's.
    const quill = await companyFile(dir, "quill-labs");
    expect(quill.sources.map(({ source }) => source)).toEqual(["manual", "yc"]);
    expect(quill.facts.stage?.value).toBe("Seed");
    expect(git(dir, "ls-files", "companies")).not.toMatch(/quill-labs-2/);
  });

  test("rerunning the same import changes nothing and says so", async () => {
    const dir = await exampleDataRepo();
    const env = await testEnv();
    await run(["import", "yc", "--data-dir", dir], env, TODAY, {
      fetch: ycWeb().fetch,
    });
    const head = git(dir, "rev-parse", "HEAD");

    const again = await run(["import", "yc", "--data-dir", dir], env, TODAY, {
      fetch: ycWeb().fetch,
    });

    expect(again.exitCode).toBe(0);
    expect(again.stdout).toMatchInlineSnapshot(`
      "read: 7
      added: []
      present: 4
      updated: []
      filteredOut: 3
      overLimit: 0
      result: "nothing changed: every Company that passed is already in the Data repo"
      help[2]: Run \`leadline show <slug>\` to see a Company's facts and sources,Run \`leadline list\` to see every Company
      "
    `);
    expect(git(dir, "rev-parse", "HEAD")).toBe(head);
    expect(git(dir, "status", "--porcelain")).toBe("");
  });

  test("--all skips every filter and reads the full directory, newest batch first up to --limit", async () => {
    const dir = await exampleDataRepo();
    const web = ycWeb();

    const result = await run(
      ["import", "yc", "--all", "--limit", "3", "--data-dir", dir],
      await testEnv(),
      TODAY,
      { fetch: web.fetch },
    );

    expect(result.exitCode).toBe(0);
    expect(web.requested).toEqual([
      "https://yc-oss.github.io/api/companies/all.json",
    ]);
    expect(result.stdout).toMatchInlineSnapshot(`
      "read: 7
      added[2]{company,name}:
        lanternfish-labs,Lanternfish Labs
        ironmill-freight,Ironmill Freight
      present: 1
      updated: []
      filteredOut: 0
      overLimit: 4
      commit: "import yc: 2 added"
      help[3]: Run \`leadline show lanternfish-labs\` to see a Company's facts and sources,Run \`leadline list\` to see every Company,Run \`leadline import yc --all --limit 7\` to import past the limit
      "
    `);
    expect(git(dir, "log", "-1", "--format=%s")).toBe("import yc: 2 added\n");
  });

  test("a row with neither url nor slug has no YC page to source its facts, so it is filtered out", async () => {
    const dir = await exampleDataRepo();
    const [lanternfish] = YC_DIRECTORY;
    const { url: _url, slug: _slug, ...pageless } = lanternfish ?? {};

    const result = await run(
      ["import", "yc", "--data-dir", dir, "--json"],
      await testEnv(),
      TODAY,
      { fetch: ycWeb([pageless]).fetch },
    );

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      read: 1,
      added: [],
      filteredOut: 1,
    });
    expect(git(dir, "log", "--format=%s")).toBe("example: data repo\n");
  });

  test("a directory that answers with an error imports nothing and exits 1", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      ["import", "yc", "--data-dir", dir],
      await testEnv(),
      TODAY,
      {
        fetch: fakeWeb({
          [YC_HIRING_URL]: Response.json(
            { message: "unavailable" },
            { status: 503 },
          ),
        }).fetch,
      },
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "The YC directory at https://yc-oss.github.io/api/companies/hiring.json answered 503, so nothing was imported."
      help[1]: Run \`leadline import yc\` again later
      "
    `);
    expect(git(dir, "log", "--format=%s")).toBe("example: data repo\n");
  });

  test("a source other than yc exits 1, naming the one there is", async () => {
    const result = await run(["import", "crunchbase"], await testEnv(), TODAY, {
      fetch: ycWeb().fetch,
    });

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "leadline import got a bad source: the one source is yc, as in \`leadline import yc\`."
      help[1]: Run \`leadline import --help\` to see its flags
      "
    `);
  });
});
