// The allowed Status transitions (ADR-0002), checked for every pair of Statuses
// against the table written out by hand from the ADR.
import { describe, expect, test } from "vitest";
import {
  allowedStatuses,
  CLOSED_STATUSES,
  isClosed,
  STATUSES,
  type Status,
} from "../transitions.ts";

const EXPECTED: Record<Exclude<Status, "parked">, readonly Status[]> = {
  open: [
    "reached",
    "talking",
    "interviewing",
    "offer",
    "parked",
    "lost",
    "withdrawn",
  ],
  reached: ["talking", "interviewing", "offer", "parked", "lost", "withdrawn"],
  talking: ["interviewing", "offer", "parked", "lost", "withdrawn"],
  interviewing: ["offer", "parked", "lost", "withdrawn"],
  offer: ["parked", "accepted", "declined", "lost"],
  accepted: [],
  declined: [],
  lost: [],
  withdrawn: [],
};

// Parked returns only to where it was parked from, or closes as that Status could.
const EXPECTED_FROM_PARKED: Record<string, readonly Status[]> = {
  open: ["open", "lost", "withdrawn"],
  reached: ["reached", "lost", "withdrawn"],
  talking: ["talking", "lost", "withdrawn"],
  interviewing: ["interviewing", "lost", "withdrawn"],
  offer: ["offer", "accepted", "declined", "lost"],
};

describe("allowedStatuses", () => {
  test("lists the ten Statuses, four of them closed", () => {
    expect(STATUSES).toEqual([
      "open",
      "reached",
      "talking",
      "interviewing",
      "offer",
      "parked",
      "accepted",
      "declined",
      "lost",
      "withdrawn",
    ]);
    expect(CLOSED_STATUSES).toEqual([
      "accepted",
      "declined",
      "lost",
      "withdrawn",
    ]);
    expect(STATUSES.filter(isClosed)).toEqual(CLOSED_STATUSES);
  });

  for (const [from, allowed] of Object.entries(EXPECTED)) {
    for (const to of STATUSES) {
      const legal = allowed.includes(to);
      test(`${from} → ${to} is ${legal ? "allowed" : "refused"}`, () => {
        expect(allowedStatuses(from as Status, null).includes(to)).toBe(legal);
      });
    }
  }

  for (const [parkedFrom, allowed] of Object.entries(EXPECTED_FROM_PARKED)) {
    for (const to of STATUSES) {
      const legal = allowed.includes(to);
      test(`parked from ${parkedFrom} → ${to} is ${legal ? "allowed" : "refused"}`, () => {
        expect(
          allowedStatuses("parked", parkedFrom as Status).includes(to),
        ).toBe(legal);
      });
    }
  }

  test("lists the allowed set in Status order", () => {
    expect(allowedStatuses("offer", null)).toEqual([
      "parked",
      "accepted",
      "declined",
      "lost",
    ]);
    expect(allowedStatuses("parked", "offer")).toEqual([
      "offer",
      "accepted",
      "declined",
      "lost",
    ]);
  });
});
