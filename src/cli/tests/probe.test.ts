import { execFileSync } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  EXAMPLE_TODAY,
  exampleDataRepo,
  testEnv,
} from "../../../examples/example-data-repo.ts";
import { fakeWeb, json, page } from "../../../examples/fake-web.ts";
import { run } from "../run.ts";

const TODAY = EXAMPLE_TODAY;
const NOW = "2026-12-07T09:00:00.000Z";

const NORTHWIND_CAREERS = page(
  '<a href="https://boards.greenhouse.io/northwind">See our open roles</a>',
);
const NORTHWIND_BOARD = json({
  jobs: [
    {
      title: "Founding Engineer, Routing",
      location: { name: "Port Avalon" },
      absolute_url: "https://boards.greenhouse.io/northwind/jobs/101",
    },
    {
      title: "Operations Lead",
      location: { name: "Remote" },
      absolute_url: "https://boards.greenhouse.io/northwind/jobs/102",
    },
  ],
});
const NORTHWIND_BOARD_API =
  "https://boards-api.greenhouse.io/v1/boards/northwind/jobs";

async function readCompanyFile(dir: string, slug: string) {
  return JSON.parse(
    await readFile(join(dir, "companies", `${slug}.json`), "utf8"),
  );
}

function lastCommit(dir: string): string {
  return execFileSync("git", ["-C", dir, "log", "-1", "--format=%s"], {
    encoding: "utf8",
  }).trim();
}

beforeEach(() => {
  // Only Date: Git and timeouts keep their real clocks.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(NOW) });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("leadline probe <slug>", () => {
  test("records the roles of the board a careers page links, with source and fetch time", async () => {
    const dir = await exampleDataRepo();
    const web = fakeWeb({
      "https://northwind.example": page("<h1>Northwind AI</h1>"),
      "https://northwind.example/careers": NORTHWIND_CAREERS,
      [NORTHWIND_BOARD_API]: NORTHWIND_BOARD,
    });

    const result = await run(
      ["probe", "northwind-ai", "--data-dir", dir],
      await testEnv(),
      TODAY,
      { fetch: web.fetch },
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "probed[1]{slug,outcome,roles,detail}:
        northwind-ai,found,"2 open, 1 matching","Read 2 roles from the greenhouse board \`northwind\` linked on https://northwind.example/careers."
      commit: "probe: northwind-ai"
      help[2]: "Run \`leadline show northwind-ai\` to see its roles, with those matching your Profile marked",Run \`leadline list --fields roles\` to compare open roles across Companies
      "
    `);
    const company = await readCompanyFile(dir, "northwind-ai");
    expect(company.roles).toEqual({
      ats: "greenhouse",
      boardId: "northwind",
      foundOn: "https://northwind.example/careers",
      items: [
        {
          title: "Founding Engineer, Routing",
          location: "Port Avalon",
          url: "https://boards.greenhouse.io/northwind/jobs/101",
        },
        {
          title: "Operations Lead",
          location: "Remote",
          url: "https://boards.greenhouse.io/northwind/jobs/102",
        },
      ],
      source: "greenhouse",
      url: NORTHWIND_BOARD_API,
      fetchedAt: NOW,
    });
    expect(company.probes).toEqual([
      {
        at: NOW,
        outcome: "found",
        detail: expect.stringContaining("greenhouse"),
      },
    ]);
    expect(lastCommit(dir)).toBe("probe: northwind-ai");
  });

  test("a rerun that finds the same roles records the probe but leaves roles unchanged", async () => {
    const dir = await exampleDataRepo();
    const web = fakeWeb({
      "https://northwind.example": NORTHWIND_CAREERS,
      [NORTHWIND_BOARD_API]: NORTHWIND_BOARD,
    });
    const env = await testEnv();
    const probe = () =>
      run(["probe", "northwind-ai", "--data-dir", dir], env, TODAY, {
        fetch: web.fetch,
      });
    await probe();
    const first = await readCompanyFile(dir, "northwind-ai");

    vi.setSystemTime(new Date("2026-12-08T09:00:00.000Z"));
    const result = await probe();

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain(
      'northwind-ai,found,"2 open, 1 matching (unchanged)"',
    );
    const second = await readCompanyFile(dir, "northwind-ai");
    expect(second.roles).toEqual(first.roles);
    expect(second.probes.map(({ at }: { at: string }) => at)).toEqual([
      NOW,
      "2026-12-08T09:00:00.000Z",
    ]);
  });

  test("a website that links no board is recorded as no-board, keeping earlier roles", async () => {
    const dir = await exampleDataRepo();
    const env = await testEnv();
    await run(["probe", "northwind-ai", "--data-dir", dir], env, TODAY, {
      fetch: fakeWeb({
        "https://northwind.example": NORTHWIND_CAREERS,
        [NORTHWIND_BOARD_API]: NORTHWIND_BOARD,
      }).fetch,
    });
    const earlier = await readCompanyFile(dir, "northwind-ai");

    vi.setSystemTime(new Date("2026-12-08T09:00:00.000Z"));
    const web = fakeWeb({
      "https://northwind.example": page("<h1>Northwind AI</h1>"),
      "https://northwind.example/careers": page("<p>Write to us.</p>"),
    });
    const result = await run(
      ["probe", "northwind-ai", "--data-dir", dir],
      env,
      TODAY,
      { fetch: web.fetch },
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "probed[1]{slug,outcome,roles,detail}:
        northwind-ai,no-board,"2 open, 1 matching (kept from 2026-12-07)","No Greenhouse, Ashby or Lever board is linked from https://northwind.example, https://northwind.example/careers."
      commit: "probe: northwind-ai"
      help[2]: "Run \`leadline show northwind-ai\` to see its roles, with those matching your Profile marked",Run \`leadline list --fields roles\` to compare open roles across Companies
      "
    `);
    expect(web.requested).toEqual([
      "https://northwind.example",
      "https://northwind.example/careers",
      "https://northwind.example/jobs",
    ]);
    const company = await readCompanyFile(dir, "northwind-ai");
    expect(company.roles).toEqual(earlier.roles);
    expect(company.probes.at(-1)).toEqual({
      at: "2026-12-08T09:00:00.000Z",
      outcome: "no-board",
      detail:
        "No Greenhouse, Ashby or Lever board is linked from https://northwind.example, https://northwind.example/careers.",
    });
  });

  test("a network failure is recorded as failed, keeping earlier roles", async () => {
    const dir = await exampleDataRepo();
    const env = await testEnv();
    await run(["probe", "northwind-ai", "--data-dir", dir], env, TODAY, {
      fetch: fakeWeb({
        "https://northwind.example": NORTHWIND_CAREERS,
        [NORTHWIND_BOARD_API]: NORTHWIND_BOARD,
      }).fetch,
    });
    const earlier = await readCompanyFile(dir, "northwind-ai");

    const dropped = new TypeError("fetch failed", {
      cause: Object.assign(new Error("connect ECONNREFUSED"), {
        code: "ECONNREFUSED",
      }),
    });
    const result = await run(
      ["probe", "northwind-ai", "--data-dir", dir],
      env,
      TODAY,
      {
        fetch: fakeWeb({
          "https://northwind.example": dropped,
          "https://northwind.example/careers": dropped,
          "https://northwind.example/jobs": dropped,
        }).fetch,
      },
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "probed[1]{slug,outcome,roles,detail}:
        northwind-ai,failed,"2 open, 1 matching (kept from 2026-12-07)","Could not read any of the website's pages: https://northwind.example failed: ECONNREFUSED; https://northwind.example/careers failed: ECONNREFUSED; https://northwind.example/jobs failed: ECONNREFUSED."
      commit: "probe: northwind-ai"
      help[2]: "Run \`leadline show northwind-ai\` to see its roles, with those matching your Profile marked",Run \`leadline list --fields roles\` to compare open roles across Companies
      "
    `);
    const company = await readCompanyFile(dir, "northwind-ai");
    expect(company.roles).toEqual(earlier.roles);
    expect(
      company.probes.map(({ outcome }: { outcome: string }) => outcome),
    ).toEqual(["found", "failed"]);
  });

  test("a board whose API fails is recorded as failed, with no roles yet", async () => {
    const dir = await exampleDataRepo();
    const result = await run(
      ["probe", "quill-labs", "--json", "--data-dir", dir],
      await testEnv(),
      TODAY,
      {
        fetch: fakeWeb({
          "https://quill.example": page(
            '<iframe src="https://jobs.ashbyhq.com/quill/embed"></iframe>',
          ),
          "https://api.ashbyhq.com/posting-api/job-board/quill": new Response(
            "Unavailable",
            { status: 503 },
          ),
        }).fetch,
      },
    );

    expect(JSON.parse(result.stdout).probed).toEqual([
      {
        slug: "quill-labs",
        outcome: "failed",
        roles: "none found",
        detail:
          "Found the ashby board `quill` linked on https://quill.example, but its API answered HTTP 503.",
      },
    ]);
    const company = await readCompanyFile(dir, "quill-labs");
    expect(company.roles).toBeNull();
  });
});

describe("leadline probe --unjudged", () => {
  // Only the four unjudged Companies are probed; the judged ones are skipped.
  test("probes every unjudged Company in one commit", async () => {
    const dir = await exampleDataRepo();
    const web = fakeWeb({
      "https://northwind.example": NORTHWIND_CAREERS,
      [NORTHWIND_BOARD_API]: NORTHWIND_BOARD,
      "https://quill.example": page("<h1>Quill Labs</h1>"),
    });

    const result = await run(
      ["probe", "--unjudged", "--data-dir", dir],
      await testEnv(),
      TODAY,
      { fetch: web.fetch },
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "probed[4]{slug,outcome,roles,detail}:
        harbor-loom,failed,none found,"Could not read any of the website's pages: https://harborloom.example answered HTTP 404; https://harborloom.example/careers answered HTTP 404; https://harborloom.example/jobs answered HTTP 404."
        northwind-ai,found,"2 open, 1 matching","Read 2 roles from the greenhouse board \`northwind\` linked on https://northwind.example."
        quill-labs,no-board,none found,"No Greenhouse, Ashby or Lever board is linked from https://quill.example."
        tallow-systems,failed,none found,"Could not read any of the website's pages: https://tallow.example answered HTTP 404; https://tallow.example/careers answered HTTP 404; https://tallow.example/jobs answered HTTP 404."
      commit: "probe: 4 companies"
      help[2]: "Run \`leadline show <slug>\` to see its roles, with those matching your Profile marked",Run \`leadline list --fields roles\` to compare open roles across Companies
      "
    `);
    expect(lastCommit(dir)).toBe("probe: 4 companies");
    const quill = await readCompanyFile(dir, "quill-labs");
    expect(quill.probes).toHaveLength(1);
  });

  test("an empty Data repo says there is nothing to probe and commits nothing", async () => {
    const dir = await exampleDataRepo();
    await rm(join(dir, "companies"), { recursive: true });

    const result = await run(
      ["probe", "--unjudged", "--data-dir", dir],
      await testEnv(),
      TODAY,
      { fetch: fakeWeb({}).fetch },
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "probed: []
      empty: The Data repo has no Companies yet.
      help[1]: Run \`leadline add <name> --website <url>\` to add a Company
      "
    `);
    expect(lastCommit(dir)).toBe("example: data repo");
  });
});

describe("leadline probe input", () => {
  test.each([
    ["neither a slug nor --unjudged", ["probe"]],
    ["both a slug and --unjudged", ["probe", "northwind-ai", "--unjudged"]],
  ])("%s exits 1 naming the choice", async (_case, argv) => {
    const dir = await exampleDataRepo();

    const result = await run(
      [...argv, "--data-dir", dir],
      await testEnv(),
      TODAY,
      { fetch: fakeWeb({}).fetch },
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "leadline probe got a bad slug: give one Company's <slug> or --unjudged, not both or neither."
      help[1]: Run \`leadline probe --help\` to see its flags
      "
    `);
  });

  test("an unknown slug exits 1 and fetches nothing", async () => {
    const dir = await exampleDataRepo();
    const web = fakeWeb({});

    const result = await run(
      ["probe", "nobody-inc", "--data-dir", dir],
      await testEnv(),
      TODAY,
      { fetch: web.fetch },
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toContain(
      "The Data repo has no Company `nobody-inc`.",
    );
    expect(web.requested).toEqual([]);
  });
});

describe("probed roles in show and list", () => {
  async function probedNorthwind(): Promise<string> {
    const dir = await exampleDataRepo();
    await run(
      ["probe", "northwind-ai", "--data-dir", dir],
      await testEnv(),
      TODAY,
      {
        fetch: fakeWeb({
          "https://northwind.example": NORTHWIND_CAREERS,
          [NORTHWIND_BOARD_API]: NORTHWIND_BOARD,
        }).fetch,
      },
    );
    return dir;
  }

  test("show lists every role, marking those matching a Profile role, then the latest probes", async () => {
    const dir = await probedNorthwind();

    const result = await run(
      ["show", "northwind-ai", "--full", "--data-dir", dir],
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
        oneLiner,"Northwind AI builds route planning for regional ferry operators: it reads tide tables, berth schedules and crew rosters, then proposes a day's sailings that a dispatcher can accept, edit or reject from one screen, with every change explained in plain words.",yc,"https://yc.example/companies/northwind-ai","2026-11-28T08:30:00.000Z"
      roles:
        ats: greenhouse
        boardId: northwind
        foundOn: "https://northwind.example"
        items[2]{title,location,url,matchesProfile}:
          "Founding Engineer, Routing",Port Avalon,"https://boards.greenhouse.io/northwind/jobs/101",true
          Operations Lead,Remote,"https://boards.greenhouse.io/northwind/jobs/102",false
        source: greenhouse
        url: "https://boards-api.greenhouse.io/v1/boards/northwind/jobs"
        fetchedAt: "2026-12-07T09:00:00.000Z"
      probes[1]{at,outcome,detail}:
        "2026-12-07T09:00:00.000Z",found,"Read 2 roles from the greenhouse board \`northwind\` linked on https://northwind.example."
      verdict: unjudged
      people: []
      opportunity: none
      help[2]: Run \`leadline judge northwind-ai --verdict strong|maybe|no --reason <criterion>=<text>\` to judge it,Run \`leadline list\` to see every Company
      "
    `);
  });

  test("list --fields roles counts open and matching roles", async () => {
    const dir = await probedNorthwind();

    const result = await run(
      ["list", "--fields", "roles", "--data-dir", dir],
      await testEnv(),
      TODAY,
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "total: 18 of 18
      companies[18]{slug,name,verdict,status,roles}:
        brightwater-health,Brightwater Health,maybe,reached,"-"
        copperline-freight,Copperline Freight,maybe,parked,"-"
        driftwood-analytics,Driftwood Analytics,no,"-","-"
        fernhollow-studio,Fernhollow Studio,maybe,"-","-"
        glasswing-data,Glasswing Data,strong,offer,"-"
        hanami-labs,Hanami 花見 Labs,maybe,talking,"-"
        harbor-loom,Harbor Loom,unjudged,talking,"-"
        harbor-signal,Harbor Signal,strong,"-","-"
        ironbark-security,Ironbark Security,no,"-","-"
        kestrel-robotics,Kestrel Robotics,strong,reached,"3 open, 2 matching"
        lumen-forge,Lumen Forge,strong,open,"-"
        moorland-maps,Moorland Maps,strong,"-","-"
        mossbank-energy,Mossbank Energy,maybe,parked,"-"
        northwind-ai,Northwind AI,unjudged,"-","2 open, 1 matching"
        orbital-pantry,Orbital Pantry,strong,interviewing,"-"
        quill-labs,Quill Labs,unjudged,"-","-"
        saltmarsh-bio,Saltmarsh Bio,strong,"-","-"
        tallow-systems,Tallow Systems,unjudged,"-","-"
      help[2]: Run \`leadline show <slug>\` to see a Company's facts and sources,"Run \`leadline list --fields <field,...>\` to add columns, such as website or a fact name"
      "
    `);
  });
});
