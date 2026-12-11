// Pursuing a Company (ADR-0002): `open`, `status` and `person add`, each a commit,
// and `list --status`, which lists Opportunities instead of Companies.
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  EXAMPLE_TODAY,
  exampleDataRepo,
  testEnv,
} from "../../../examples/example-data-repo.ts";
import { run } from "../run.ts";

const TODAY = EXAMPLE_TODAY;
const NOW = "2026-12-07T09:00:00.000Z";

function git(dir: string, ...args: string[]): string {
  return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" });
}

async function companyFile(dir: string, slug: string) {
  return JSON.parse(
    await readFile(join(dir, "companies", `${slug}.json`), "utf8"),
  );
}

async function leadline(dir: string, ...args: string[]) {
  return run([...args, "--data-dir", dir], await testEnv(), TODAY, {
    now: NOW,
  });
}

describe("leadline open", () => {
  test("opens Opportunity 1 on a Company and commits", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(dir, "open", "quill-labs");

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "company: quill-labs
      opportunity: 1
      status: open
      result: opened
      commit: "open: quill-labs"
      help[3]: Run \`leadline person add quill-labs --name <name>\` to add someone to write to,Run \`leadline status quill-labs reached\` once you've sent a message or applied,Run \`leadline show quill-labs\` to see where it stands
      "
    `);
    const [opportunity] = (await companyFile(dir, "quill-labs")).opportunities;
    expect(opportunity).toEqual({
      id: 1,
      status: "open",
      openedOn: TODAY,
      closedOn: null,
      closeReason: null,
      parkedFrom: null,
      parkedUntil: null,
      nextAction: null,
      links: [],
      moves: [],
    });
    expect(git(dir, "log", "-1", "--format=%s")).toBe("open: quill-labs\n");
    expect(git(dir, "status", "--porcelain")).toBe("");
  });

  test("exits 1 on a Company with an open Opportunity", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(dir, "open", "harbor-loom");

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "harbor-loom already has an open Opportunity, 2, at \`talking\`; a Company has one open at a time."
      help[2]: Run \`leadline show harbor-loom\` to see where it stands,Run \`leadline status harbor-loom <status>\` to move or close it
      "
    `);
  });

  test("opens a new Opportunity on a Company whose Opportunities are all closed", async () => {
    const dir = await exampleDataRepo();
    await leadline(
      dir,
      "status",
      "harbor-loom",
      "withdrawn",
      "--reason",
      "role filled",
    );

    const result = await leadline(dir, "open", "harbor-loom");

    expect(result.exitCode).toBe(0);
    const { opportunities } = await companyFile(dir, "harbor-loom");
    expect(
      opportunities.map(({ id, status }: { id: number; status: string }) => [
        id,
        status,
      ]),
    ).toEqual([
      [1, "lost"],
      [2, "withdrawn"],
      [3, "open"],
    ]);
  });
});

describe("leadline status", () => {
  test("a legal move commits and says where it came from", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(dir, "status", "harbor-loom", "interviewing");

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "company: harbor-loom
      opportunity: 2
      status: interviewing
      result: moved from talking
      commit: "status: harbor-loom interviewing"
      help[1]: Run \`leadline show harbor-loom\` to see where it stands
      "
    `);
    expect(
      (await companyFile(dir, "harbor-loom")).opportunities[1].status,
    ).toBe("interviewing");
    expect(git(dir, "log", "-1", "--format=%s")).toBe(
      "status: harbor-loom interviewing\n",
    );
  });

  test("an illegal move exits 1 naming the allowed set, and writes nothing", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(dir, "status", "harbor-loom", "reached");

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "Opportunity 2 on harbor-loom is \`talking\`, so it can move to interviewing, offer, parked, lost or withdrawn, not reached."
      help[1]: Run \`leadline status harbor-loom <status>\` with one of those
      "
    `);
    expect(git(dir, "log", "--format=%s")).toBe("example: data repo\n");
  });

  test("parked needs --until, then stores it and returns only to where it came from", async () => {
    const dir = await exampleDataRepo();

    const refused = await leadline(dir, "status", "harbor-loom", "parked");
    expect(refused.exitCode).toBe(1);
    expect(refused.stdout).toMatchInlineSnapshot(`
      "error: "Parking needs a return date: give --until <YYYY-MM-DD>."
      help[1]: Run \`leadline status harbor-loom parked --until <YYYY-MM-DD>\`
      "
    `);

    const parked = await leadline(
      dir,
      "status",
      "harbor-loom",
      "parked",
      "--until",
      "2027-01-15",
    );
    expect(parked.exitCode).toBe(0);
    expect(
      (await companyFile(dir, "harbor-loom")).opportunities[1],
    ).toMatchObject({
      status: "parked",
      parkedFrom: "talking",
      parkedUntil: "2027-01-15",
    });

    const elsewhere = await leadline(
      dir,
      "status",
      "harbor-loom",
      "interviewing",
    );
    expect(elsewhere.exitCode).toBe(1);
    expect(elsewhere.stdout).toContain(
      "can move to talking, lost or withdrawn",
    );

    const back = await leadline(dir, "status", "harbor-loom", "talking");
    expect(back.exitCode).toBe(0);
  });

  test("--until must be a calendar date", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(
      dir,
      "status",
      "harbor-loom",
      "parked",
      "--until",
      "next week",
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatch(/^error: .*until/);
  });

  test("closing as lost without --reason is refused; with it, closedOn and closeReason are stored", async () => {
    const dir = await exampleDataRepo();

    const refused = await leadline(dir, "status", "harbor-loom", "lost");
    expect(refused.exitCode).toBe(1);
    expect(refused.stdout).toMatchInlineSnapshot(`
      "error: "Closing as lost needs a reason: give --reason <text>."
      help[1]: Run \`leadline status harbor-loom lost --reason <text>\`
      "
    `);

    const closed = await leadline(
      dir,
      "status",
      "harbor-loom",
      "lost",
      "--reason",
      "no reply",
    );
    expect(closed.exitCode).toBe(0);
    expect(
      (await companyFile(dir, "harbor-loom")).opportunities[1],
    ).toMatchObject({
      status: "lost",
      closedOn: TODAY,
      closeReason: "no reply",
    });
  });

  test("repeating a move changes nothing and says so", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(dir, "status", "harbor-loom", "talking");

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "company: harbor-loom
      opportunity: 2
      status: talking
      result: "already talking, so nothing changed"
      help[1]: Run \`leadline show harbor-loom\` to see where it stands
      "
    `);
    expect(git(dir, "log", "--format=%s")).toBe("example: data repo\n");
  });

  test("a Company with no Opportunity points at open", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(dir, "status", "quill-labs", "reached");

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: quill-labs has no open Opportunity.
      help[1]: Run \`leadline open quill-labs\` to open an Opportunity
      "
    `);
  });
});

describe("leadline person add", () => {
  test("stores an unverified Person with its source, and repeating it is a no-op", async () => {
    const dir = await exampleDataRepo();
    const line = [
      "person",
      "add",
      "quill-labs",
      "--name",
      "Ines Varga",
      "--role",
      "CTO",
      "--email",
      "ines@quill.example",
      "--source",
      "team-page",
      "--source-url",
      "https://quill.example/about",
    ];

    const added = await leadline(dir, ...line);
    expect(added.exitCode).toBe(0);
    expect(added.stdout).toMatchInlineSnapshot(`
      "company: quill-labs
      person: ines-varga
      verified: false
      result: added
      commit: "person add: quill-labs ines-varga"
      help[1]: Run \`leadline show quill-labs\` to see its People
      "
    `);
    expect((await companyFile(dir, "quill-labs")).people).toEqual([
      {
        id: "ines-varga",
        name: "Ines Varga",
        role: "CTO",
        handle: null,
        email: "ines@quill.example",
        verified: false,
        sources: [
          {
            source: "team-page",
            url: "https://quill.example/about",
            fetchedAt: NOW,
          },
        ],
      },
    ]);
    expect(git(dir, "log", "-1", "--format=%s")).toBe(
      "person add: quill-labs ines-varga\n",
    );

    const again = await leadline(dir, ...line);
    expect(again.exitCode).toBe(0);
    expect(again.stdout).toMatchInlineSnapshot(`
      "company: quill-labs
      person: ines-varga
      result: "already added, so nothing changed"
      help[1]: Run \`leadline show quill-labs\` to see its People
      "
    `);
    expect(git(dir, "log", "--format=%s").split("\n")).toHaveLength(3);
  });

  test("an email without --source is refused", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(
      dir,
      "person",
      "add",
      "quill-labs",
      "--name",
      "Ines Varga",
      "--email",
      "ines@quill.example",
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "A Person's email or handle needs a source: give --source <label>."
      help[1]: Run \`leadline person add quill-labs --name <name> --email <email> --source <label>\`
      "
    `);
  });

  test("only add follows person", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(
      dir,
      "person",
      "remove",
      "quill-labs",
      "--name",
      "Ines Varga",
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "leadline person got a bad action: the only person command is \`add\`."
      help[1]: Run \`leadline person --help\` to see its flags
      "
    `);
  });
});

describe("leadline list --status", () => {
  test("lists Opportunities at that Status, with the Next action's date and the total", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(dir, "list", "--status", "talking");

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "total: 2 of 14
      opportunities[2]{slug,status,next}:
        hanami-labs,talking,2026-12-14
        harbor-loom,talking,2026-12-09
      help[2]: Run \`leadline show <slug>\` to see a Company and its Opportunity,Run \`leadline status <slug> <status>\` to move an Opportunity on
      "
    `);
  });

  test("closed Opportunities are listed too, with - for no Next action", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(dir, "list", "--status", "lost");

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "total: 2 of 14
      opportunities[2]{slug,status,next}:
        harbor-loom,lost,"-"
        saltmarsh-bio,lost,"-"
      help[2]: Run \`leadline show <slug>\` to see a Company and its Opportunity,Run \`leadline status <slug> <status>\` to move an Opportunity on
      "
    `);
  });

  test("says so when no Opportunity is at that Status", async () => {
    // The Example data repo has every Status, so its one offer is accepted first.
    const dir = await exampleDataRepo();
    await leadline(dir, "status", "glasswing-data", "accepted");

    const result = await leadline(dir, "list", "--status", "offer");

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "total: 0 of 14
      opportunities: []
      empty: No Opportunity is offer.
      help[2]: Run \`leadline show <slug>\` to see a Company and its Opportunity,Run \`leadline status <slug> <status>\` to move an Opportunity on
      "
    `);
  });

  test("an unknown Status exits 1", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(dir, "list", "--status", "ghosted");

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatch(/^error: .*status/);
  });

  test("a Verdict filter with --status is refused", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(
      dir,
      "list",
      "--status",
      "talking",
      "--verdict",
      "strong",
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: "--verdict and --unjudged filter Companies, so they can't be given with --status."
      help[1]: Run \`leadline list --status <status>\` without --verdict or --unjudged
      "
    `);
  });
});

describe("leadline show", () => {
  test("prints the People and the latest Opportunity", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(dir, "show", "harbor-loom");

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "slug: harbor-loom
      name: Harbor Loom
      website: "https://harborloom.example"
      sources[1]{source,url,fetchedAt}:
        manual,null,"2026-09-14T11:00:00.000Z"
      facts: []
      verdict: unjudged
      people[1]{id,name,role,email,handle,verified,source}:
        mara-okafor,Mara Okafor,Founder,mara@harborloom.example,"-",false,team-page
      opportunity:
        id: 2
        status: talking
        openedOn: 2026-11-30
        nextAction:
          date: 2026-12-09
          action: send the founder a short note on the pilot
        moves: []
        links: []
      earlierOpportunities[1]{id,status,openedOn,closedOn,closeReason}:
        1,lost,2026-09-14,2026-10-20,no reply
      help[2]: Run \`leadline judge harbor-loom --verdict strong|maybe|no --reason <criterion>=<text>\` to judge it,Run \`leadline list\` to see every Company
      "
    `);
  });
});
