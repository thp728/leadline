// Logging a Move (ADR-0002): a dated event on the open Opportunity, with the
// fields its kind needs, never changing the Status, and a no-op when repeated.
import { describe, expect, test } from "vitest";
import { LeadlineError } from "../errors.ts";
import { logMove, type MoveInput, timeline } from "../move.ts";
import {
  type Opportunity,
  openOpportunity,
  setStatus,
} from "../opportunity.ts";
import type { Person } from "../person.ts";

const TODAY = "2026-12-07";

const MARA: Person = {
  id: "mara-okafor",
  name: "Mara Okafor",
  role: "Founder",
  handle: null,
  email: "mara@acme.example",
  verified: false,
  sources: [
    { source: "team-page", url: null, fetchedAt: "2026-12-01T10:00:00.000Z" },
  ],
};

const unopened = {
  slug: "acme-robotics",
  people: [MARA],
  opportunities: [] as Opportunity[],
};
const company = openOpportunity(unopened, "2026-12-01").company;

function refusal(action: () => unknown): string {
  try {
    action();
  } catch (error) {
    expect(error).toBeInstanceOf(LeadlineError);
    return (error as LeadlineError).message;
  }
  throw new Error("expected a refusal");
}

function logged(input: MoveInput, at = company) {
  return logMove(at, input, TODAY);
}

describe("logMove", () => {
  test("records a message on the open Opportunity, dated today, keeping its text", () => {
    const result = logged({
      kind: "message",
      person: "mara-okafor",
      channel: "email",
      text: "Saw your post on berth scheduling; could we talk?",
    });

    expect(result.outcome).toBe("logged");
    expect(result.move).toEqual({
      date: TODAY,
      kind: "message",
      person: "mara-okafor",
      channel: "email",
      text: "Saw your post on berth scheduling; could we talk?",
    });
    expect(result.company.opportunities[0]?.moves).toEqual([result.move]);
  });

  test("takes the date given, such as a Move logged late", () => {
    const { move } = logged({ kind: "note", date: "2026-12-03", text: "met" });

    expect(move).toEqual({ date: "2026-12-03", kind: "note", text: "met" });
  });

  test("records each kind with only the fields it was given", () => {
    for (const kind of ["reply", "offer", "rejected", "note"] as const) {
      expect(logged({ kind }).move).toEqual({ date: TODAY, kind });
    }
    expect(
      logged({
        kind: "applied",
        role: "Product Engineer",
        url: "https://acme.example/jobs/42",
        channel: "other",
      }).move,
    ).toEqual({
      date: TODAY,
      kind: "applied",
      channel: "other",
      role: "Product Engineer",
      url: "https://acme.example/jobs/42",
    });
    expect(
      logged({ kind: "interview", round: 2, interviewType: "technical" }).move,
    ).toEqual({
      date: TODAY,
      kind: "interview",
      round: 2,
      interviewType: "technical",
    });
  });

  test("applied needs a role, and interview a round", () => {
    expect(refusal(() => logged({ kind: "applied" }))).toBe(
      "An applied Move needs the role applied for: give --role <role>.",
    );
    expect(refusal(() => logged({ kind: "interview" }))).toBe(
      "An interview Move needs its round: give --round <n>.",
    );
  });

  test("refuses the fields of another kind", () => {
    expect(refusal(() => logged({ kind: "message", role: "CTO" }))).toBe(
      "--role is only for an applied Move, not message.",
    );
    expect(
      refusal(() =>
        logged({ kind: "reply", url: "https://acme.example/jobs/42" }),
      ),
    ).toBe("--url is only for an applied Move, not reply.");
    expect(
      refusal(() => logged({ kind: "applied", role: "CTO", round: 1 })),
    ).toBe("--round is only for an interview Move, not applied.");
    expect(
      refusal(() => logged({ kind: "note", interviewType: "technical" })),
    ).toBe("--interview-type is only for an interview Move, not note.");
  });

  test("a Person must be one already on the Company", () => {
    expect(
      refusal(() => logged({ kind: "message", person: "jo-bloggs" })),
    ).toBe(
      "acme-robotics has no Person `jo-bloggs`; its People are mara-okafor.",
    );
    expect(
      refusal(() =>
        logged(
          { kind: "message", person: "jo-bloggs" },
          { ...company, people: [] },
        ),
      ),
    ).toBe("acme-robotics has no Person `jo-bloggs`; its People are none yet.");
  });

  test("never changes the Status", () => {
    const { company: after } = logged({ kind: "reply" });

    expect(after.opportunities[0]?.status).toBe("open");
  });

  test("a Move identical in date, kind, person and text is a no-op", () => {
    const input: MoveInput = {
      kind: "message",
      person: "mara-okafor",
      channel: "email",
      text: "Following up",
    };
    const first = logged(input);

    const again = logged({ ...input, channel: "linkedin" }, first.company);

    expect(again.outcome).toBe("unchanged");
    expect(again.company).toBe(first.company);
    expect(again.move).toEqual(first.move);
    expect(
      logged({ ...input, text: "Second note" }, first.company).outcome,
    ).toBe("logged");
  });

  test("refuses a Company with no open Opportunity, pointing at open", () => {
    expect(refusal(() => logged({ kind: "note" }, unopened))).toBe(
      "acme-robotics has no open Opportunity.",
    );
  });

  describe("the Status it hints at", () => {
    test("a message or applied on an open Opportunity suggests reached", () => {
      expect(logged({ kind: "message" }).suggest).toBe("reached");
      expect(logged({ kind: "applied", role: "CTO" }).suggest).toBe("reached");
    });

    test("a reply suggests talking where talking is allowed", () => {
      expect(logged({ kind: "reply" }).suggest).toBe("talking");
      const reached = setStatus(company, { status: "reached" }, TODAY).company;
      expect(logged({ kind: "reply" }, reached).suggest).toBe("talking");
      const talking = setStatus(company, { status: "talking" }, TODAY).company;
      expect(logged({ kind: "reply" }, talking).suggest).toBeUndefined();
    });

    test("no hint once past open, or for other kinds", () => {
      const reached = setStatus(company, { status: "reached" }, TODAY).company;
      expect(logged({ kind: "message" }, reached).suggest).toBeUndefined();
      expect(logged({ kind: "note" }).suggest).toBeUndefined();
    });
  });
});

describe("timeline", () => {
  test("lists the Moves newest first, later-logged first within a day", () => {
    let at = company;
    for (const [date, text] of [
      ["2026-12-02", "first"],
      ["2026-12-05", "third"],
      ["2026-12-02", "second"],
    ] as const) {
      at = logMove(at, { kind: "note", date, text }, TODAY).company;
    }
    const opportunity = at.opportunities[0];
    if (!opportunity) throw new Error("expected an Opportunity");

    expect(timeline(opportunity).map(({ text }) => text)).toEqual([
      "third",
      "second",
      "first",
    ]);
  });
});
