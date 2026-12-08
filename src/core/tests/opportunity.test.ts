// Opening an Opportunity and moving its Status (ADR-0002): at most one open per
// Company, checked transitions, `parked` with a return date, and a reason to close.
import { describe, expect, test } from "vitest";
import { LeadlineError } from "../errors.ts";
import {
  addLink,
  type Opportunity,
  OpportunitySchema,
  openOpportunity,
  openOpportunityOf,
  requireOpenOpportunity,
  setNextAction,
  setStatus,
  updateOpenOpportunity,
} from "../opportunity.ts";

const TODAY = "2026-12-07";

interface Pursued {
  readonly slug: string;
  readonly opportunities: readonly Opportunity[];
}

const company: Pursued = { slug: "acme-robotics", opportunities: [] };

function opened(at: Pursued = company): Pursued {
  return openOpportunity(at, TODAY).company;
}

function moved(
  at: Pursued,
  status: Parameters<typeof setStatus>[1]["status"],
  extra: { until?: string; reason?: string } = {},
): Pursued {
  return setStatus(at, { status, ...extra }, TODAY).company;
}

function refusal(action: () => unknown): string {
  try {
    action();
  } catch (error) {
    expect(error).toBeInstanceOf(LeadlineError);
    return (error as LeadlineError).message;
  }
  throw new Error("expected a refusal");
}

describe("openOpportunity", () => {
  test("opens Opportunity 1 as open today, with nothing else set", () => {
    const result = openOpportunity(company, TODAY);

    expect(result.opportunity).toEqual({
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
    expect(result.company.opportunities).toEqual([result.opportunity]);
    expect(OpportunitySchema.parse(result.opportunity)).toEqual(
      result.opportunity,
    );
  });

  test("refuses a second open Opportunity, parked included", () => {
    expect(refusal(() => opened(opened()))).toBe(
      "acme-robotics already has an open Opportunity, 1, at `open`; a Company has one open at a time.",
    );
    const parked = moved(opened(), "parked", { until: "2027-01-10" });
    expect(refusal(() => opened(parked))).toContain("1, at `parked`");
  });

  test("opens Opportunity 2 once the first is closed", () => {
    const closed = moved(opened(), "lost", { reason: "no reply" });

    const result = openOpportunity(closed, TODAY);

    expect(result.opportunity.id).toBe(2);
    expect(result.company.opportunities.map(({ id }) => id)).toEqual([1, 2]);
    expect(openOpportunityOf(result.company)?.id).toBe(2);
  });
});

describe("setStatus", () => {
  test("moves forward, skipping ahead, and says where from", () => {
    const result = setStatus(opened(), { status: "interviewing" }, TODAY);

    expect(result.outcome).toBe("moved");
    expect(result.from).toBe("open");
    expect(result.opportunity.status).toBe("interviewing");
  });

  test("refuses an illegal move, naming the allowed set", () => {
    expect(refusal(() => moved(moved(opened(), "talking"), "reached"))).toBe(
      "Opportunity 1 on acme-robotics is `talking`, so it can move to interviewing, offer, parked, lost or withdrawn, not reached.",
    );
  });

  test("refuses parked without a return date", () => {
    expect(refusal(() => moved(opened(), "parked"))).toBe(
      "Parking needs a return date: give --until <YYYY-MM-DD>.",
    );
  });

  test("parked stores the return date and where it was parked from", () => {
    const parked = moved(moved(opened(), "talking"), "parked", {
      until: "2027-01-10",
    });

    expect(openOpportunityOf(parked)).toMatchObject({
      status: "parked",
      parkedFrom: "talking",
      parkedUntil: "2027-01-10",
    });
  });

  test("a parked Opportunity returns only to where it was parked from, clearing the park", () => {
    const parked = moved(moved(opened(), "talking"), "parked", {
      until: "2027-01-10",
    });

    expect(refusal(() => moved(parked, "interviewing"))).toBe(
      "Opportunity 1 on acme-robotics is `parked` from talking, so it can move to talking, lost or withdrawn, not interviewing.",
    );
    expect(openOpportunityOf(moved(parked, "talking"))).toMatchObject({
      status: "talking",
      parkedFrom: null,
      parkedUntil: null,
    });
  });

  test("closing as declined, lost or withdrawn needs a reason", () => {
    const offer = moved(opened(), "offer");
    for (const status of ["declined", "lost"] as const) {
      expect(refusal(() => moved(offer, status))).toBe(
        `Closing as ${status} needs a reason: give --reason <text>.`,
      );
    }
    expect(refusal(() => moved(opened(), "withdrawn"))).toBe(
      "Closing as withdrawn needs a reason: give --reason <text>.",
    );
  });

  test("closing stores the date and the reason, which is optional for accepted", () => {
    const lost = setStatus(
      opened(),
      { status: "lost", reason: "no reply" },
      TODAY,
    );
    expect(lost.opportunity).toMatchObject({
      status: "lost",
      closedOn: TODAY,
      closeReason: "no reply",
    });
    expect(openOpportunityOf(lost.company)).toBeUndefined();

    const accepted = setStatus(
      moved(opened(), "offer"),
      { status: "accepted" },
      TODAY,
    );
    expect(accepted.opportunity).toMatchObject({
      status: "accepted",
      closedOn: TODAY,
      closeReason: null,
    });
  });

  test("closing a parked Opportunity clears the park", () => {
    const parked = moved(opened(), "parked", { until: "2027-01-10" });

    const result = setStatus(
      parked,
      { status: "withdrawn", reason: "role filled" },
      TODAY,
    );

    expect(result.opportunity).toMatchObject({
      status: "withdrawn",
      parkedFrom: null,
      parkedUntil: null,
    });
  });

  test("--until and --reason are refused where they don't apply", () => {
    expect(
      refusal(() => moved(opened(), "reached", { until: "2027-01-10" })),
    ).toBe("--until is only for parked, not reached.");
    expect(
      refusal(() => moved(opened(), "reached", { reason: "warm intro" })),
    ).toBe("--reason is only for closing, not for reached.");
  });

  test("repeating the Status already set changes nothing and says so", () => {
    const talking = moved(opened(), "talking");
    expect(setStatus(talking, { status: "talking" }, TODAY)).toMatchObject({
      outcome: "unchanged",
      company: talking,
    });

    const parked = moved(opened(), "parked", { until: "2027-01-10" });
    expect(
      setStatus(parked, { status: "parked", until: "2027-01-10" }, TODAY)
        .outcome,
    ).toBe("unchanged");

    const lost = moved(opened(), "lost", { reason: "no reply" });
    expect(
      setStatus(lost, { status: "lost", reason: "no reply" }, TODAY).outcome,
    ).toBe("unchanged");
  });

  test("parked again with another date is refused", () => {
    const parked = moved(opened(), "parked", { until: "2027-01-10" });

    expect(
      refusal(() => moved(parked, "parked", { until: "2027-02-01" })),
    ).toBe(
      "Opportunity 1 on acme-robotics is already parked until 2027-01-10; move it back to open first to park it until another date.",
    );
  });

  test("a closed Opportunity never moves, and open starts a new one", () => {
    const lost = moved(opened(), "lost", { reason: "no reply" });

    expect(refusal(() => moved(lost, "open"))).toBe(
      "Opportunity 1 on acme-robotics is closed as lost, and a closed Status never moves.",
    );
  });

  test("a Company never opened has no Status to set", () => {
    expect(refusal(() => moved(company, "reached"))).toBe(
      "acme-robotics has no open Opportunity.",
    );
  });
});

describe("for commands that change the open Opportunity", () => {
  test("requireOpenOpportunity refuses without one and points at open", () => {
    try {
      requireOpenOpportunity(company);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(LeadlineError);
      expect((error as LeadlineError).help).toEqual([
        "Run `leadline open acme-robotics` to open an Opportunity",
      ]);
    }
  });

  test("updateOpenOpportunity replaces only the open Opportunity", () => {
    const reopened = opened(moved(opened(), "lost", { reason: "no reply" }));

    const changed = updateOpenOpportunity(reopened, (opportunity) => ({
      ...opportunity,
      nextAction: { action: "follow up with the founder", date: "2026-12-10" },
    }));

    expect(changed.opportunities[0]).toEqual(reopened.opportunities[0]);
    expect(changed.opportunities[1]?.nextAction).toEqual({
      action: "follow up with the founder",
      date: "2026-12-10",
    });
  });
});

describe("OpportunitySchema", () => {
  test("refuses a parked Opportunity with no return date, and an unparked one with one", () => {
    const base = opened().opportunities[0];
    expect(
      OpportunitySchema.safeParse({ ...base, status: "parked" }).success,
    ).toBe(false);
    expect(
      OpportunitySchema.safeParse({ ...base, parkedUntil: "2027-01-10" })
        .success,
    ).toBe(false);
  });

  test("refuses a closed Opportunity with no closedOn, and an open one with one", () => {
    const base = opened().opportunities[0];
    expect(
      OpportunitySchema.safeParse({ ...base, status: "lost" }).success,
    ).toBe(false);
    expect(
      OpportunitySchema.safeParse({ ...base, closedOn: TODAY }).success,
    ).toBe(false);
  });
});

describe("setNextAction", () => {
  const action = { action: "follow up with the founder", date: "2026-12-10" };

  test("sets the one Next action, replacing any before it", () => {
    const first = setNextAction(opened(), action);
    expect(first.outcome).toBe("set");
    expect(first.company.opportunities[0]?.nextAction).toEqual(action);

    const second = setNextAction(first.company, {
      action: "finish the take-home",
      date: "2026-12-12",
    });
    expect(second.outcome).toBe("set");
    expect(second.company.opportunities[0]?.nextAction).toEqual({
      action: "finish the take-home",
      date: "2026-12-12",
    });
  });

  test("setting the same action and date again is a no-op", () => {
    const { company: set } = setNextAction(opened(), action);

    const again = setNextAction(set, { ...action });

    expect(again.outcome).toBe("unchanged");
    expect(again.company).toBe(set);
  });

  test("null clears it, and clearing none is a no-op", () => {
    const { company: set } = setNextAction(opened(), action);

    const cleared = setNextAction(set, null);
    expect(cleared.outcome).toBe("cleared");
    expect(cleared.company.opportunities[0]?.nextAction).toBeNull();

    expect(setNextAction(cleared.company, null).outcome).toBe("unchanged");
  });

  test("refuses a Company with no open Opportunity", () => {
    expect(refusal(() => setNextAction(company, action))).toBe(
      "acme-robotics has no open Opportunity.",
    );
  });
});

describe("addLink", () => {
  const link = { label: "prep notes", url: "~/notes/acme-prep.md" };

  test("adds a Link with a URL or a file path", () => {
    const first = addLink(opened(), link);
    const second = addLink(first.company, {
      label: "resume sent",
      url: "https://files.example/resume-v3.pdf",
    });

    expect(first.outcome).toBe("added");
    expect(second.company.opportunities[0]?.links).toEqual([
      link,
      { label: "resume sent", url: "https://files.example/resume-v3.pdf" },
    ]);
  });

  test("the same label and URL again is a no-op", () => {
    const { company: added } = addLink(opened(), link);

    const again = addLink(added, { ...link });

    expect(again.outcome).toBe("unchanged");
    expect(again.company).toBe(added);
  });

  test("refuses a Company with no open Opportunity", () => {
    expect(refusal(() => addLink(company, link))).toBe(
      "acme-robotics has no open Opportunity.",
    );
  });
});

describe("OpportunitySchema's Moves and Links", () => {
  const base = { ...opened().opportunities[0] };
  const accepts = (moves: unknown[]) =>
    OpportunitySchema.safeParse({ ...base, moves }).success;

  test("accepts each kind with its own fields", () => {
    expect(
      accepts([
        {
          date: TODAY,
          kind: "message",
          person: "mara",
          channel: "x",
          text: "hi",
        },
        {
          date: TODAY,
          kind: "applied",
          role: "CTO",
          url: "https://acme.example/jobs/1",
        },
        { date: TODAY, kind: "interview", round: 1, interviewType: "screen" },
        { date: TODAY, kind: "rejected" },
      ]),
    ).toBe(true);
  });

  test("refuses a Move missing its kind's field, carrying another kind's, or on an unknown channel", () => {
    expect(accepts([{ date: TODAY, kind: "applied" }])).toBe(false);
    expect(accepts([{ date: TODAY, kind: "interview" }])).toBe(false);
    expect(accepts([{ date: TODAY, kind: "message", round: 1 }])).toBe(false);
    expect(accepts([{ date: TODAY, kind: "note", channel: "fax" }])).toBe(
      false,
    );
    expect(accepts([{ date: "7 Dec", kind: "note" }])).toBe(false);
  });

  test("refuses a Link without a label or URL", () => {
    expect(
      OpportunitySchema.safeParse({ ...base, links: [{ label: "notes" }] })
        .success,
    ).toBe(false);
  });
});
