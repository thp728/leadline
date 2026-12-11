// The home view's read model (ADR-0004, ADR-0009): what's due today, as a pure
// function of the Companies and today.
import { describe, expect, test } from "vitest";
import { homeView } from "../home.ts";
import {
  openOpportunity,
  type Pursued,
  setNextAction,
  setStatus,
} from "../opportunity.ts";

const TODAY = "2026-12-07";

function pursuing(slug: string): Pursued {
  return openOpportunity({ slug, opportunities: [] }, "2026-11-01").company;
}

function withNextAction(slug: string, action: string, date: string): Pursued {
  return setNextAction(pursuing(slug), { action, date }).company;
}

function parkedUntil(slug: string, until: string): Pursued {
  return setStatus(pursuing(slug), { status: "parked", until }, "2026-11-20")
    .company;
}

describe("homeView", () => {
  test("lists Next actions due today or earlier, oldest first, with days overdue", () => {
    const view = homeView(
      [
        withNextAction("lumen-forge", "write to the CTO", "2026-12-07"),
        withNextAction("brightwater-health", "follow up", "2026-12-01"),
        withNextAction("kestrel-robotics", "check the portal", "2026-12-06"),
      ],
      TODAY,
    );

    expect(view).toEqual({
      due: [
        {
          slug: "brightwater-health",
          action: "follow up",
          date: "2026-12-01",
          daysOverdue: 6,
        },
        {
          slug: "kestrel-robotics",
          action: "check the portal",
          date: "2026-12-06",
          daysOverdue: 1,
        },
        {
          slug: "lumen-forge",
          action: "write to the CTO",
          date: "2026-12-07",
          daysOverdue: 0,
        },
      ],
    });
  });

  test("leaves out Next actions dated after today", () => {
    const view = homeView(
      [withNextAction("harbor-loom", "send a note", "2026-12-08")],
      TODAY,
    );

    expect(view.due).toEqual([]);
  });

  test("lists a parked Opportunity whose return date has arrived among them, as parked until its date", () => {
    const view = homeView(
      [
        withNextAction("lumen-forge", "write to the CTO", "2026-12-07"),
        parkedUntil("mossbank-energy", "2026-12-05"),
        parkedUntil("quill-labs", "2026-12-07"),
        parkedUntil("copperline-freight", "2027-01-15"),
      ],
      TODAY,
    );

    expect(view.due).toEqual([
      {
        slug: "mossbank-energy",
        action: "parked until 2026-12-05",
        date: "2026-12-05",
        daysOverdue: 2,
      },
      {
        slug: "lumen-forge",
        action: "write to the CTO",
        date: "2026-12-07",
        daysOverdue: 0,
      },
      {
        slug: "quill-labs",
        action: "parked until 2026-12-07",
        date: "2026-12-07",
        daysOverdue: 0,
      },
    ]);
  });

  test("skips a closed Opportunity, even one that still carries a Next action", () => {
    const offered = setStatus(
      withNextAction("moorland-maps", "send the signed offer", "2026-12-01"),
      { status: "offer" },
      "2026-11-25",
    ).company;
    const accepted = setStatus(
      offered,
      { status: "accepted" },
      "2026-12-02",
    ).company;
    expect(accepted.opportunities[0]?.nextAction).not.toBeNull();

    expect(homeView([accepted], TODAY).due).toEqual([]);
  });

  test("counts days overdue across a month and a year", () => {
    const view = homeView(
      [withNextAction("hanami-labs", "reply", "2025-12-31")],
      "2026-03-01",
    );

    expect(view.due[0]?.daysOverdue).toBe(60);
  });

  test("is empty with no Companies", () => {
    expect(homeView([], TODAY)).toEqual({ due: [] });
  });
});
