// The Verdict (ADR-0002): strong, maybe or no, the day judged, and one reason
// per Profile Criterion (ADR-0003). `unknown` is a reason; re-judging overwrites.
import { describe, expect, test } from "vitest";
import { addCompany, type Company, parseCompany } from "../company.ts";
import { LeadlineError } from "../errors.ts";
import type { Criterion } from "../profile.ts";
import { judge } from "../verdict.ts";

const CRITERIA: readonly Criterion[] = [
  {
    id: "ownership",
    question: "Would the role own a real problem end to end?",
  },
  { id: "stage", question: "Is the company at a stage worth joining now?" },
  { id: "team", question: "Would I learn from the people I'd work with?" },
];

const ACME: Company = addCompany([], {
  name: "Acme Robotics",
  website: "acme.example",
  source: {
    source: "manual",
    url: null,
    fetchedAt: "2026-12-01T09:00:00.000Z",
  },
}).company;

const EVERY_REASON = [
  "ownership=Founding engineer owns the planner",
  "stage=Seed, raised this year",
  "team=unknown",
];

describe("judge", () => {
  test("sets the Verdict, the day judged and a reason per Criterion, in the Profile's order", () => {
    const result = judge(ACME, CRITERIA, {
      value: "strong",
      reasons: ["team=unknown", ...EVERY_REASON.slice(0, 2)],
      today: "2026-12-07",
    });

    expect(result.outcome).toBe("judged");
    expect(result.company).toEqual({
      ...ACME,
      verdict: {
        value: "strong",
        judgedOn: "2026-12-07",
        reasons: {
          ownership: "Founding engineer owns the planner",
          stage: "Seed, raised this year",
          team: "unknown",
        },
      },
    });
    expect(Object.keys(result.company.verdict?.reasons ?? {})).toEqual([
      "ownership",
      "stage",
      "team",
    ]);
  });

  test("judging again with the same value and reasons is unchanged, keeping the first day", () => {
    const first = judge(ACME, CRITERIA, {
      value: "maybe",
      reasons: EVERY_REASON,
      today: "2026-12-07",
    }).company;

    const again = judge(first, CRITERIA, {
      value: "maybe",
      reasons: [...EVERY_REASON].reverse().map((reason) => ` ${reason} `),
      today: "2026-12-09",
    });

    expect(again.outcome).toBe("unchanged");
    expect(again.company).toBe(first);
  });

  test("re-judging overwrites the value, the day and the reasons", () => {
    const first = judge(ACME, CRITERIA, {
      value: "maybe",
      reasons: EVERY_REASON,
      today: "2026-12-07",
    }).company;

    const again = judge(first, CRITERIA, {
      value: "no",
      reasons: [...EVERY_REASON.slice(0, 2), "team=Two people, both remote"],
      today: "2026-12-09",
    });

    expect(again.outcome).toBe("judged");
    expect(again.company.verdict).toEqual({
      value: "no",
      judgedOn: "2026-12-09",
      reasons: {
        ownership: "Founding engineer owns the planner",
        stage: "Seed, raised this year",
        team: "Two people, both remote",
      },
    });
  });
});

describe("judge refuses a Verdict that doesn't answer the Profile", () => {
  function refusal(reasons: readonly string[]): LeadlineError {
    try {
      judge(ACME, CRITERIA, { value: "strong", reasons, today: "2026-12-07" });
    } catch (error) {
      if (error instanceof LeadlineError) return error;
      throw error;
    }
    throw new Error("judge accepted the reasons");
  }

  test("a reason for a Criterion the Profile doesn't have names the Profile's ids", () => {
    const error = refusal([...EVERY_REASON, "pay=unknown", "remote=yes"]);

    expect(error.message).toBe(
      "--reason got `pay` and `remote`, which aren't Criteria in the Profile; its Criteria are ownership, stage and team.",
    );
    expect(error.help).toEqual([
      "Run `leadline judge acme-robotics --verdict strong --reason ownership=<text> --reason stage=<text> --reason team=<text>`, giving `unknown` where you don't know",
      "Add a Criterion to profile.toml first if you want to judge on it",
    ]);
  });

  test("a missing Criterion names the ids that have no reason", () => {
    const error = refusal([EVERY_REASON[0] ?? ""]);

    expect(error.message).toBe(
      "A Verdict needs a reason for every Criterion, but got none for stage and team; give `unknown` where you don't know.",
    );
    expect(error.help).toEqual([
      "Run `leadline judge acme-robotics --verdict strong --reason ownership=<text> --reason stage=<text> --reason team=<text>`, giving `unknown` where you don't know",
    ]);
  });

  test("a reason not written as <criterion>=<text> is refused", () => {
    expect(refusal([...EVERY_REASON, "great team"]).message).toBe(
      "--reason got `great team`, but a reason is `<criterion>=<text>`, such as `ownership=unknown`.",
    );
  });

  test("an empty reason is refused, pointing at unknown", () => {
    expect(refusal([...EVERY_REASON.slice(0, 2), "team=  "]).message).toBe(
      "--reason gave `team` no text; give `team=unknown` if you don't know yet.",
    );
  });

  test("two reasons for one Criterion are refused", () => {
    expect(refusal([...EVERY_REASON, "stage=Series A"]).message).toBe(
      "--reason got 2 reasons for `stage`; give one per Criterion.",
    );
  });
});

describe("a Company file's Verdict", () => {
  test("one that isn't strong, maybe or no is refused, naming the field", () => {
    const raw = {
      ...ACME,
      verdict: { value: "great", judgedOn: "2026-12-07", reasons: {} },
    };

    expect(() => parseCompany(raw, "companies/acme-robotics.json")).toThrow(
      'companies/acme-robotics.json has a bad verdict.value: Invalid option: expected one of "strong"|"maybe"|"no".',
    );
  });
});
