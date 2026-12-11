// An Opportunity's Status and the moves allowed between them (ADR-0002). Status
// is set explicitly and checked here; it is never derived from Moves.

export const STATUSES = [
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
] as const;

export type Status = (typeof STATUSES)[number];

/** The Statuses that close an Opportunity. A closed Status never moves. */
export const CLOSED_STATUSES = [
  "accepted",
  "declined",
  "lost",
  "withdrawn",
] as const satisfies readonly Status[];

export type ClosedStatus = (typeof CLOSED_STATUSES)[number];

/** The closing Statuses that need a reason: every close but `accepted`. */
export const REASON_REQUIRED: readonly Status[] = [
  "declined",
  "lost",
  "withdrawn",
];

/** The forward path; skipping ahead along it is allowed. */
const FORWARD: readonly Status[] = [
  "open",
  "reached",
  "talking",
  "interviewing",
  "offer",
];

export function isClosed(status: Status): status is ClosedStatus {
  return (CLOSED_STATUSES as readonly Status[]).includes(status);
}

/**
 * The Statuses an Opportunity at `status` may move to, in Status order.
 * `parkedFrom` is the Status a parked Opportunity was parked from, and is
 * ignored for any other Status.
 */
export function allowedStatuses(
  status: Status,
  parkedFrom: Status | null,
): Status[] {
  if (status === "parked") {
    if (parkedFrom === null || parkedFrom === "parked") return [];
    const closes: readonly Status[] = allowedStatuses(parkedFrom, null).filter(
      isClosed,
    );
    return STATUSES.filter((to) => to === parkedFrom || closes.includes(to));
  }
  if (isClosed(status)) return [];
  const ahead = FORWARD.slice(FORWARD.indexOf(status) + 1);
  const leave: readonly Status[] =
    status === "offer"
      ? ["parked", "accepted", "declined", "lost"]
      : ["parked", "lost", "withdrawn"];
  return STATUSES.filter((to) => ahead.includes(to) || leave.includes(to));
}
