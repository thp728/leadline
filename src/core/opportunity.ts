// The Opportunity (ADR-0002): one pursuit of one Company, opened when the user
// decides to pursue it. A Company has at most one open at a time, so commands
// address it by the Company's slug; a closed one stays on the Company and a later
// search opens the next id. Pure: callers write and commit the Company returned.
import { z } from "zod";
import { CalendarDateSchema } from "./dates.ts";
import { LeadlineError } from "./errors.ts";
import { MoveSchema } from "./lib/move-schema.ts";
import { text } from "./lib/provenance.ts";
import {
  allowedStatuses,
  isClosed,
  REASON_REQUIRED,
  STATUSES,
  type Status,
} from "./transitions.ts";

const NextActionSchema = z.strictObject({
  action: z.string().trim().min(1),
  date: CalendarDateSchema,
});

/** Points at something kept outside Leadline, such as prep notes or the resume sent. */
const LinkSchema = z.strictObject({
  label: text,
  /** A URL or a file path. */
  url: text,
});

export const OpportunitySchema = z
  .strictObject({
    /** Counts up per Company: 1, then 2 for a later search. */
    id: z.number().int().positive(),
    status: z.enum(STATUSES),
    openedOn: CalendarDateSchema,
    closedOn: CalendarDateSchema.nullable(),
    closeReason: z.string().trim().min(1).nullable(),
    parkedFrom: z.enum(STATUSES).nullable(),
    parkedUntil: CalendarDateSchema.nullable(),
    nextAction: NextActionSchema.nullable(),
    links: z.array(LinkSchema),
    /** In the order logged; `timeline` in move.ts sorts them newest first. */
    moves: z.array(MoveSchema),
  })
  .superRefine((opportunity, context) => {
    const parked = opportunity.status === "parked";
    if (parked !== (opportunity.parkedUntil !== null)) {
      context.addIssue({
        code: "custom",
        path: ["parkedUntil"],
        message: parked
          ? "a parked Opportunity needs its return date"
          : "only a parked Opportunity has a return date",
      });
    }
    if (parked !== (opportunity.parkedFrom !== null)) {
      context.addIssue({
        code: "custom",
        path: ["parkedFrom"],
        message: parked
          ? "a parked Opportunity needs the Status it was parked from"
          : "only a parked Opportunity has a parkedFrom",
      });
    }
    if (isClosed(opportunity.status) !== (opportunity.closedOn !== null)) {
      context.addIssue({
        code: "custom",
        path: ["closedOn"],
        message: isClosed(opportunity.status)
          ? "a closed Opportunity needs the date it closed"
          : "only a closed Opportunity has a closedOn",
      });
    }
  });

export type Opportunity = z.infer<typeof OpportunitySchema>;
export type NextAction = z.infer<typeof NextActionSchema>;
export type Link = z.infer<typeof LinkSchema>;

/** What these functions need of a Company, so they take and return a whole one. */
export interface Pursued {
  readonly slug: string;
  readonly opportunities: readonly Opportunity[];
}

/** The Company's open Opportunity, parked included, if it has one. */
export function openOpportunityOf(company: Pursued): Opportunity | undefined {
  return company.opportunities.find(({ status }) => !isClosed(status));
}

/** The open Opportunity, or a LeadlineError pointing at `leadline open`. */
export function requireOpenOpportunity(company: Pursued): Opportunity {
  const opportunity = openOpportunityOf(company);
  if (opportunity) return opportunity;
  throw new LeadlineError(`${company.slug} has no open Opportunity.`, [
    `Run \`leadline open ${company.slug}\` to open an Opportunity`,
  ]);
}

/** `company` with its open Opportunity replaced by `change(it)`; refuses without one. */
export function updateOpenOpportunity<C extends Pursued>(
  company: C,
  change: (opportunity: Opportunity) => Opportunity,
): C {
  const open = requireOpenOpportunity(company);
  return {
    ...company,
    opportunities: company.opportunities.map((opportunity) =>
      opportunity === open ? change(opportunity) : opportunity,
    ),
  };
}

/**
 * Sets the open Opportunity's one Next action, replacing any before it, or
 * clears it with `null`. Setting the same action and date, or clearing none, is
 * a no-op.
 */
export function setNextAction<C extends Pursued>(
  company: C,
  nextAction: NextAction | null,
): { outcome: "set" | "cleared" | "unchanged"; company: C } {
  const open = requireOpenOpportunity(company);
  const current = open.nextAction;
  if (
    current?.action === nextAction?.action &&
    current?.date === nextAction?.date
  ) {
    return { outcome: "unchanged", company };
  }
  return {
    outcome: nextAction ? "set" : "cleared",
    company: updateOpenOpportunity(company, (opportunity) => ({
      ...opportunity,
      nextAction,
    })),
  };
}

/** Adds a Link to the open Opportunity; the same label and URL again is a no-op. */
export function addLink<C extends Pursued>(
  company: C,
  link: Link,
): { outcome: "added" | "unchanged"; company: C } {
  const open = requireOpenOpportunity(company);
  if (
    open.links.some(
      ({ label, url }) => label === link.label && url === link.url,
    )
  ) {
    return { outcome: "unchanged", company };
  }
  return {
    outcome: "added",
    company: updateOpenOpportunity(company, (opportunity) => ({
      ...opportunity,
      links: [...opportunity.links, { label: link.label, url: link.url }],
    })),
  };
}

/** Opens the Company's next Opportunity as `open` on `today`; refuses while one is open. */
export function openOpportunity<C extends Pursued>(
  company: C,
  today: string,
): { company: C; opportunity: Opportunity } {
  const open = openOpportunityOf(company);
  if (open) {
    throw new LeadlineError(
      `${company.slug} already has an open Opportunity, ${open.id}, at \`${open.status}\`; a Company has one open at a time.`,
      [
        `Run \`leadline show ${company.slug}\` to see where it stands`,
        `Run \`leadline status ${company.slug} <status>\` to move or close it`,
      ],
    );
  }
  const opportunity: Opportunity = {
    id: Math.max(0, ...company.opportunities.map(({ id }) => id)) + 1,
    status: "open",
    openedOn: today,
    closedOn: null,
    closeReason: null,
    parkedFrom: null,
    parkedUntil: null,
    nextAction: null,
    links: [],
    moves: [],
  };
  return {
    company: {
      ...company,
      opportunities: [...company.opportunities, opportunity],
    },
    opportunity,
  };
}

export interface StatusChange {
  readonly status: Status;
  /** The return date, `YYYY-MM-DD`; required for `parked` and refused otherwise. */
  readonly until?: string | undefined;
  /** Why it closed; required for declined, lost and withdrawn, optional for accepted. */
  readonly reason?: string | undefined;
}

/**
 * What `status` did: `moved` the Opportunity on from `from`, or left it
 * `unchanged` because it already stood there. Only `moved` has anything to write.
 */
export interface StatusResult<C> {
  readonly outcome: "moved" | "unchanged";
  readonly company: C;
  readonly opportunity: Opportunity;
  readonly from: Status;
}

/**
 * Sets the Status of the Company's latest Opportunity, checked against the
 * allowed transitions. A closed one never moves, but repeating its close is a
 * no-op, as is repeating any Status already set.
 */
export function setStatus<C extends Pursued>(
  company: C,
  change: StatusChange,
  today: string,
): StatusResult<C> {
  // The latest is the open one when any is open, since ids count up.
  const opportunity =
    company.opportunities.at(-1) ?? requireOpenOpportunity(company);
  const { status } = change;
  const unchanged = (): StatusResult<C> => ({
    outcome: "unchanged",
    company,
    opportunity,
    from: opportunity.status,
  });
  const name = `Opportunity ${opportunity.id} on ${company.slug}`;

  if (isClosed(opportunity.status)) {
    if (
      status === opportunity.status &&
      (change.reason ?? null) === opportunity.closeReason
    ) {
      return unchanged();
    }
    throw new LeadlineError(
      `${name} is closed as ${opportunity.status}, and a closed Status never moves.`,
      [
        `Run \`leadline open ${company.slug}\` to start a new Opportunity on it`,
      ],
    );
  }

  checkFlags(company.slug, change);
  if (status === opportunity.status) {
    if (status !== "parked" || change.until === opportunity.parkedUntil) {
      return unchanged();
    }
    throw new LeadlineError(
      `${name} is already parked until ${opportunity.parkedUntil}; move it back to ${opportunity.parkedFrom} first to park it until another date.`,
      [
        `Run \`leadline status ${company.slug} ${opportunity.parkedFrom}\` to return it`,
      ],
    );
  }

  const allowed = allowedStatuses(opportunity.status, opportunity.parkedFrom);
  if (!allowed.includes(status)) {
    const at =
      opportunity.status === "parked"
        ? `\`parked\` from ${opportunity.parkedFrom}`
        : `\`${opportunity.status}\``;
    throw new LeadlineError(
      `${name} is ${at}, so it can move to ${list(allowed)}, not ${status}.`,
      [`Run \`leadline status ${company.slug} <status>\` with one of those`],
    );
  }

  const next: Opportunity = {
    ...opportunity,
    status,
    parkedFrom: status === "parked" ? opportunity.status : null,
    parkedUntil: status === "parked" ? (change.until ?? null) : null,
    closedOn: isClosed(status) ? today : null,
    closeReason: isClosed(status) ? (change.reason ?? null) : null,
  };
  return {
    outcome: "moved",
    company: {
      ...company,
      opportunities: company.opportunities.map((each) =>
        each === opportunity ? next : each,
      ),
    },
    opportunity: next,
    from: opportunity.status,
  };
}

/** `--until` only and always with parked; `--reason` only on a close, and always on most. */
function checkFlags(
  slug: string,
  { status, until, reason }: StatusChange,
): void {
  if (status === "parked" && until === undefined) {
    throw new LeadlineError(
      "Parking needs a return date: give --until <YYYY-MM-DD>.",
      [`Run \`leadline status ${slug} parked --until <YYYY-MM-DD>\``],
    );
  }
  if (status !== "parked" && until !== undefined) {
    throw new LeadlineError(`--until is only for parked, not ${status}.`, [
      `Run \`leadline status ${slug} ${status}\` without --until`,
    ]);
  }
  if (REASON_REQUIRED.includes(status) && reason === undefined) {
    throw new LeadlineError(
      `Closing as ${status} needs a reason: give --reason <text>.`,
      [`Run \`leadline status ${slug} ${status} --reason <text>\``],
    );
  }
  if (!isClosed(status) && reason !== undefined) {
    throw new LeadlineError(
      `--reason is only for closing, not for ${status}.`,
      [`Run \`leadline status ${slug} ${status}\` without --reason`],
    );
  }
}

function list(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} or ${items.at(-1)}`;
}
