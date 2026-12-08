import { execFileSync } from "node:child_process";
import { readdir, readFile, writeFile } from "node:fs/promises";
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

async function companyFiles(dir: string): Promise<string[]> {
  return (await readdir(join(dir, "companies"))).sort();
}

describe("leadline add", () => {
  test("writes one Company file and one commit", async () => {
    const dir = await exampleDataRepo();
    const before = await companyFiles(dir);

    const result = await run(
      [
        "add",
        "Acme Robotics",
        "--website",
        "acme.example",
        "--source",
        "manual",
        "--data-dir",
        dir,
      ],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "company: acme-robotics
      result: added
      commit: "add: acme-robotics"
      help[2]: Run \`leadline show acme-robotics\` to see its facts and sources,Run \`leadline list\` to see every Company
      "
    `);
    expect(await companyFiles(dir)).toEqual(
      [...before, "acme-robotics.json"].sort(),
    );
    const file = JSON.parse(
      await readFile(join(dir, "companies", "acme-robotics.json"), "utf8"),
    );
    expect(file).toEqual({
      schemaVersion: 1,
      slug: "acme-robotics",
      name: "Acme Robotics",
      website: "https://acme.example",
      domain: "acme.example",
      sources: [{ source: "manual", url: null, fetchedAt: expect.any(String) }],
      facts: {},
      roles: null,
      probes: [],
      verdict: null,
      people: [],
      opportunities: [],
    });
    expect(Date.parse(file.sources[0].fetchedAt)).not.toBeNaN();
    expect(git(dir, "log", "--format=%s")).toBe(
      "add: acme-robotics\nexample: data repo\n",
    );
    expect(git(dir, "status", "--porcelain")).toBe("");
  });

  test("repeating it changes nothing and says so", async () => {
    const dir = await exampleDataRepo();
    const env = await testEnv();
    const line = ["add", "Acme Robotics", "--website", "acme.example"];
    await run([...line, "--data-dir", dir], env, TODAY);
    const file = await readFile(
      join(dir, "companies", "acme-robotics.json"),
      "utf8",
    );

    const again = await run([...line, "--data-dir", dir], env, TODAY);

    expect(again.exitCode).toBe(0);
    expect(again.stdout).toMatchInlineSnapshot(`
      "company: acme-robotics
      result: "already added from manual, so nothing changed"
      help[2]: Run \`leadline show acme-robotics\` to see its facts and sources,Run \`leadline list\` to see every Company
      "
    `);
    expect(
      await readFile(join(dir, "companies", "acme-robotics.json"), "utf8"),
    ).toBe(file);
    expect(git(dir, "log", "--format=%s")).toBe(
      "add: acme-robotics\nexample: data repo\n",
    );
  });

  test("https://www.acme.example/ dedupes to the same Company", async () => {
    const dir = await exampleDataRepo();
    const env = await testEnv();
    await run(
      ["add", "Acme Robotics", "--website", "acme.example", "--data-dir", dir],
      env,
      TODAY,
    );

    const result = await run(
      [
        "add",
        "Acme",
        "--website",
        "https://www.acme.example/",
        "--data-dir",
        dir,
      ],
      env,
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("company: acme-robotics");
    expect(result.stdout).toContain("nothing changed");
    expect(await companyFiles(dir)).not.toContain("acme.json");
    expect(git(dir, "log", "--format=%s")).toBe(
      "add: acme-robotics\nexample: data repo\n",
    );
  });

  test("the same domain from a new source records that source and commits", async () => {
    const dir = await exampleDataRepo();
    const env = await testEnv();
    await run(
      ["add", "Acme Robotics", "--website", "acme.example", "--data-dir", dir],
      env,
      TODAY,
    );

    const result = await run(
      [
        "add",
        "Acme Robotics",
        "--website",
        "acme.example",
        "--source",
        "yc",
        "--source-url",
        "https://yc.example/companies/acme-robotics",
        "--data-dir",
        dir,
      ],
      env,
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "company: acme-robotics
      result: already added; recorded yc as another source
      commit: "add: acme-robotics from yc"
      help[2]: Run \`leadline show acme-robotics\` to see its facts and sources,Run \`leadline list\` to see every Company
      "
    `);
    const file = JSON.parse(
      await readFile(join(dir, "companies", "acme-robotics.json"), "utf8"),
    );
    expect(
      file.sources.map(({ source, url }: { source: string; url: string }) => [
        source,
        url,
      ]),
    ).toEqual([
      ["manual", null],
      ["yc", "https://yc.example/companies/acme-robotics"],
    ]);
    expect(git(dir, "log", "--format=%s")).toBe(
      "add: acme-robotics from yc\nadd: acme-robotics\nexample: data repo\n",
    );
  });

  test("a different domain whose name gives a taken slug is filed as -2", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      [
        "add",
        "Northwind AI",
        "--website",
        "northwind-ai.example",
        "--data-dir",
        dir,
      ],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("company: northwind-ai-2");
    expect(await companyFiles(dir)).toContain("northwind-ai-2.json");
  });

  test("refuses to add while any Company file has a newer schemaVersion, naming it", async () => {
    const dir = await exampleDataRepo();
    await writeFile(
      join(dir, "companies", "zephyr.json"),
      JSON.stringify({ schemaVersion: 2, slug: "zephyr" }),
    );

    const result = await run(
      ["add", "Acme Robotics", "--website", "acme.example", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout.replaceAll(dir, "<data-dir>")).toContain(
      "<data-dir>/companies/zephyr.json has schemaVersion 2",
    );
    expect(await companyFiles(dir)).not.toContain("acme-robotics.json");
    expect(git(dir, "log", "--format=%s")).toBe("example: data repo\n");
  });

  test("a website with no domain exits 1 and writes nothing", async () => {
    const dir = await exampleDataRepo();

    const result = await run(
      ["add", "Acme", "--website", "not a domain", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "The website \\"not a domain\\" has no domain to file the Company under; give one such as acme.example."
      help[1]: Run \`leadline add <name> --website <url>\` with the Company's own website
      "
    `);
    expect(git(dir, "log", "--format=%s")).toBe("example: data repo\n");
  });
});
