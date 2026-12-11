// Remembering where each Opportunity stands (ADR-0002): `log` records a Move,
// `next` sets the one Next action, `link` adds a Link, each a commit, and `show`
// prints the timeline of Moves and the Links.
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

function git(dir: string, ...args: string[]): string {
  return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" });
}

async function latestOpportunity(dir: string, slug: string) {
  const company = JSON.parse(
    await readFile(join(dir, "companies", `${slug}.json`), "utf8"),
  );
  return company.opportunities.at(-1);
}

async function leadline(dir: string, ...args: string[]) {
  return run([...args, "--data-dir", dir], await testEnv(), TODAY);
}

function commits(dir: string): number {
  return git(dir, "log", "--format=%s").trim().split("\n").length;
}

describe("leadline log", () => {
  test("records a message with its Person, channel and text, commits, and hints reached", async () => {
    const dir = await exampleDataRepo();
    await leadline(dir, "open", "quill-labs");

    const result = await leadline(
      dir,
      "log",
      "quill-labs",
      "message",
      "--channel",
      "linkedin",
      "--text",
      "Your post on offline-first editors made me want to build one with you.",
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "company: quill-labs
      opportunity: 1
      status: open
      move:
        date: 2026-12-07
        kind: message
        channel: linkedin
        text: Your post on offline-first editors made me want to build one with you.
      result: logged
      commit: "log: quill-labs message"
      help[3]: "Run \`leadline status quill-labs reached\` to move it on from open, once the user approves",Run \`leadline next quill-labs <action> --date <YYYY-MM-DD>\` to set the Next action,Run \`leadline show quill-labs\` to see its timeline
      "
    `);
    expect((await latestOpportunity(dir, "quill-labs")).moves).toEqual([
      {
        date: TODAY,
        kind: "message",
        channel: "linkedin",
        text: "Your post on offline-first editors made me want to build one with you.",
      },
    ]);
    expect(git(dir, "log", "-1", "--format=%s")).toBe(
      "log: quill-labs message\n",
    );
    expect(git(dir, "status", "--porcelain")).toBe("");
  });

  test("leaves the Status unchanged and, after a reply, hints talking", async () => {
    const dir = await exampleDataRepo();
    await leadline(dir, "open", "quill-labs");
    await leadline(dir, "status", "quill-labs", "reached");

    const result = await leadline(
      dir,
      "log",
      "quill-labs",
      "reply",
      "--date",
      "2026-12-06",
    );

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatchInlineSnapshot(`
      "company: quill-labs
      opportunity: 1
      status: reached
      move:
        date: 2026-12-06
        kind: reply
      result: logged
      commit: "log: quill-labs reply"
      help[3]: "Run \`leadline status quill-labs talking\` to move it on from reached, once the user approves",Run \`leadline next quill-labs <action> --date <YYYY-MM-DD>\` to set the Next action,Run \`leadline show quill-labs\` to see its timeline
      "
    `);
    expect((await latestOpportunity(dir, "quill-labs")).status).toBe("reached");
  });

  test("an applied Move needs --role, and stores the role and URL", async () => {
    const dir = await exampleDataRepo();

    const refused = await leadline(dir, "log", "harbor-loom", "applied");
    expect(refused.exitCode).toBe(1);
    expect(refused.stdout).toMatchInlineSnapshot(`
      "error: "An applied Move needs the role applied for: give --role <role>."
      help[1]: Run \`leadline log harbor-loom applied --role <role> --url <url>\`
      "
    `);

    const applied = await leadline(
      dir,
      "log",
      "harbor-loom",
      "applied",
      "--role",
      "Founding Engineer",
      "--url",
      "https://harborloom.example/jobs/founding-engineer",
    );
    expect(applied.exitCode).toBe(0);
    expect((await latestOpportunity(dir, "harbor-loom")).moves).toEqual([
      {
        date: TODAY,
        kind: "applied",
        role: "Founding Engineer",
        url: "https://harborloom.example/jobs/founding-engineer",
      },
    ]);
  });

  test("an interview Move needs --round, a positive whole number", async () => {
    const dir = await exampleDataRepo();

    const refused = await leadline(dir, "log", "harbor-loom", "interview");
    expect(refused.exitCode).toBe(1);
    expect(refused.stdout).toContain("needs its round");

    const bad = await leadline(
      dir,
      "log",
      "harbor-loom",
      "interview",
      "--round",
      "first",
    );
    expect(bad.exitCode).toBe(1);
    expect(bad.stdout).toMatch(/^error: .*round/);

    const logged = await leadline(
      dir,
      "log",
      "harbor-loom",
      "interview",
      "--round",
      "1",
      "--interview-type",
      "technical",
      "--person",
      "mara-okafor",
    );
    expect(logged.exitCode).toBe(0);
    expect((await latestOpportunity(dir, "harbor-loom")).moves).toEqual([
      {
        date: TODAY,
        kind: "interview",
        person: "mara-okafor",
        round: 1,
        interviewType: "technical",
      },
    ]);
  });

  test("every other kind logs with no extra fields", async () => {
    const dir = await exampleDataRepo();

    for (const kind of ["offer", "rejected", "note"]) {
      const result = await leadline(dir, "log", "harbor-loom", kind);
      expect(result.exitCode).toBe(0);
    }
    const { moves } = await latestOpportunity(dir, "harbor-loom");
    expect(moves.map(({ kind }: { kind: string }) => kind)).toEqual([
      "offer",
      "rejected",
      "note",
    ]);
  });

  test("an unknown kind, channel or Person exits 1, writing nothing", async () => {
    const dir = await exampleDataRepo();

    const kind = await leadline(dir, "log", "harbor-loom", "call");
    expect(kind.exitCode).toBe(1);
    expect(kind.stdout).toMatch(/^error: .*kind/);

    const channel = await leadline(
      dir,
      "log",
      "harbor-loom",
      "message",
      "--channel",
      "fax",
    );
    expect(channel.exitCode).toBe(1);
    expect(channel.stdout).toMatch(/^error: .*channel/);

    const person = await leadline(
      dir,
      "log",
      "harbor-loom",
      "message",
      "--person",
      "jo-bloggs",
    );
    expect(person.exitCode).toBe(1);
    expect(person.stdout).toMatchInlineSnapshot(`
      "error: harbor-loom has no Person \`jo-bloggs\`; its People are mara-okafor.
      help[2]: Run \`leadline show harbor-loom\` to see its People,Run \`leadline person add harbor-loom --name <name>\` to add someone
      "
    `);
    expect(commits(dir)).toBe(1);
  });

  test("repeating a Move is a no-op that says so", async () => {
    const dir = await exampleDataRepo();
    const line = ["log", "harbor-loom", "note", "--text", "pilot scoped"];
    await leadline(dir, ...line);

    const again = await leadline(dir, ...line);

    expect(again.exitCode).toBe(0);
    expect(again.stdout).toMatchInlineSnapshot(`
      "company: harbor-loom
      opportunity: 2
      status: talking
      move:
        date: 2026-12-07
        kind: note
        text: pilot scoped
      result: "already logged, so nothing changed"
      help[2]: Run \`leadline next harbor-loom <action> --date <YYYY-MM-DD>\` to set the Next action,Run \`leadline show harbor-loom\` to see its timeline
      "
    `);
    expect(commits(dir)).toBe(2);
  });

  test("a Company with no open Opportunity points at open", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(dir, "log", "quill-labs", "note");

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatchInlineSnapshot(`
      "error: quill-labs has no open Opportunity.
      help[1]: Run \`leadline open quill-labs\` to open an Opportunity
      "
    `);
  });
});

describe("leadline next", () => {
  test("sets the Next action and commits; the same again is a no-op", async () => {
    const dir = await exampleDataRepo();
    const line = [
      "next",
      "harbor-loom",
      "finish the take-home",
      "--date",
      "2026-12-11",
    ];

    const set = await leadline(dir, ...line);
    expect(set.exitCode).toBe(0);
    expect(set.stdout).toMatchInlineSnapshot(`
      "company: harbor-loom
      nextAction:
        action: finish the take-home
        date: 2026-12-11
      result: set
      commit: "next: harbor-loom"
      help[1]: Run \`leadline show harbor-loom\` to see where it stands
      "
    `);
    expect((await latestOpportunity(dir, "harbor-loom")).nextAction).toEqual({
      action: "finish the take-home",
      date: "2026-12-11",
    });
    expect(git(dir, "log", "-1", "--format=%s")).toBe("next: harbor-loom\n");

    const again = await leadline(dir, ...line);
    expect(again.exitCode).toBe(0);
    expect(again.stdout).toMatchInlineSnapshot(`
      "company: harbor-loom
      nextAction:
        action: finish the take-home
        date: 2026-12-11
      result: "already set, so nothing changed"
      help[1]: Run \`leadline show harbor-loom\` to see where it stands
      "
    `);
    expect(commits(dir)).toBe(2);
  });

  test("--clear clears it; clearing again is a no-op", async () => {
    const dir = await exampleDataRepo();

    const cleared = await leadline(dir, "next", "harbor-loom", "--clear");
    expect(cleared.exitCode).toBe(0);
    expect(cleared.stdout).toMatchInlineSnapshot(`
      "company: harbor-loom
      nextAction: none
      result: cleared
      commit: "next: harbor-loom"
      help[1]: Run \`leadline show harbor-loom\` to see where it stands
      "
    `);
    expect((await latestOpportunity(dir, "harbor-loom")).nextAction).toBeNull();

    const again = await leadline(dir, "next", "harbor-loom", "--clear");
    expect(again.stdout).toContain("nothing changed");
    expect(commits(dir)).toBe(2);
  });

  test("needs an action and --date, or --clear alone", async () => {
    const dir = await exampleDataRepo();

    const noDate = await leadline(dir, "next", "harbor-loom", "follow up");
    expect(noDate.exitCode).toBe(1);
    expect(noDate.stdout).toMatchInlineSnapshot(`
      "error: "A Next action needs the day it is due: give --date <YYYY-MM-DD>."
      help[1]: Run \`leadline next harbor-loom <action> --date <YYYY-MM-DD>\` to set it
      "
    `);

    const nothing = await leadline(dir, "next", "harbor-loom");
    expect(nothing.exitCode).toBe(1);
    expect(nothing.stdout).toMatchInlineSnapshot(`
      "error: "Give the Next action and its --date, or --clear to clear it."
      help[2]: Run \`leadline next harbor-loom <action> --date <YYYY-MM-DD>\` to set it,Run \`leadline next harbor-loom --clear\` to clear it
      "
    `);

    const both = await leadline(
      dir,
      "next",
      "harbor-loom",
      "follow up",
      "--clear",
    );
    expect(both.exitCode).toBe(1);
    expect(both.stdout).toMatchInlineSnapshot(`
      "error: "--clear takes no action or --date; give one or the other."
      help[2]: Run \`leadline next harbor-loom --clear\` to clear it,Run \`leadline next harbor-loom <action> --date <YYYY-MM-DD>\` to set it
      "
    `);

    const badDate = await leadline(
      dir,
      "next",
      "harbor-loom",
      "follow up",
      "--date",
      "Friday",
    );
    expect(badDate.exitCode).toBe(1);
    expect(badDate.stdout).toMatch(/^error: .*date/);
    expect(commits(dir)).toBe(1);
  });

  test("a Company with no open Opportunity points at open", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(
      dir,
      "next",
      "quill-labs",
      "follow up",
      "--date",
      "2026-12-10",
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toContain("leadline open quill-labs");
  });
});

describe("leadline link", () => {
  test("adds a Link and commits; the same label and URL again is a no-op", async () => {
    const dir = await exampleDataRepo();
    const line = [
      "link",
      "harbor-loom",
      "--label",
      "prep notes",
      "--url",
      "~/notes/harbor-loom-prep.md",
    ];

    const added = await leadline(dir, ...line);
    expect(added.exitCode).toBe(0);
    expect(added.stdout).toMatchInlineSnapshot(`
      "company: harbor-loom
      link:
        label: prep notes
        url: ~/notes/harbor-loom-prep.md
      result: added
      commit: "link: harbor-loom prep notes"
      help[1]: Run \`leadline show harbor-loom\` to see its Links
      "
    `);
    expect((await latestOpportunity(dir, "harbor-loom")).links).toEqual([
      { label: "prep notes", url: "~/notes/harbor-loom-prep.md" },
    ]);
    expect(git(dir, "log", "-1", "--format=%s")).toBe(
      "link: harbor-loom prep notes\n",
    );

    const again = await leadline(dir, ...line);
    expect(again.exitCode).toBe(0);
    expect(again.stdout).toMatchInlineSnapshot(`
      "company: harbor-loom
      link:
        label: prep notes
        url: ~/notes/harbor-loom-prep.md
      result: "already added, so nothing changed"
      help[1]: Run \`leadline show harbor-loom\` to see its Links
      "
    `);
    expect(commits(dir)).toBe(2);
  });

  test("needs --label and --url", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(dir, "link", "harbor-loom", "--label", "cv");

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toMatch(/^error: .*url/);
  });

  test("a Company with no open Opportunity points at open", async () => {
    const dir = await exampleDataRepo();

    const result = await leadline(
      dir,
      "link",
      "quill-labs",
      "--label",
      "cv",
      "--url",
      "https://files.example/cv.pdf",
    );

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toContain("leadline open quill-labs");
  });
});

describe("leadline show", () => {
  test("prints the timeline of Moves, newest first, and the Links", async () => {
    const dir = await exampleDataRepo();
    await leadline(
      dir,
      "log",
      "harbor-loom",
      "message",
      "--person",
      "mara-okafor",
      "--channel",
      "email",
      "--text",
      "Could the pilot start with one berth?",
      "--date",
      "2026-12-01",
    );
    await leadline(
      dir,
      "log",
      "harbor-loom",
      "interview",
      "--round",
      "1",
      "--interview-type",
      "screen",
    );
    await leadline(
      dir,
      "log",
      "harbor-loom",
      "reply",
      "--person",
      "mara-okafor",
      "--date",
      "2026-12-03",
    );
    await leadline(
      dir,
      "log",
      "harbor-loom",
      "applied",
      "--role",
      "Founding Engineer",
      "--url",
      "https://harborloom.example/jobs/1",
      "--date",
      "2026-12-02",
    );
    await leadline(
      dir,
      "link",
      "harbor-loom",
      "--label",
      "prep notes",
      "--url",
      "~/notes/harbor-loom-prep.md",
    );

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
        moves[4]{date,kind,person,channel,detail,text}:
          2026-12-07,interview,"-","-","round 1, screen","-"
          2026-12-03,reply,mara-okafor,"-","-","-"
          2026-12-02,applied,"-","-","Founding Engineer, https://harborloom.example/jobs/1","-"
          2026-12-01,message,mara-okafor,email,"-",Could the pilot start with one berth?
        links[1]{label,url}:
          prep notes,~/notes/harbor-loom-prep.md
      earlierOpportunities[1]{id,status,openedOn,closedOn,closeReason}:
        1,lost,2026-09-14,2026-10-20,no reply
      help[2]: Run \`leadline judge harbor-loom --verdict strong|maybe|no --reason <criterion>=<text>\` to judge it,Run \`leadline list\` to see every Company
      "
    `);
  });
});
