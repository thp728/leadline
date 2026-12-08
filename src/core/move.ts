// A Move (ADR-0002): one dated thing that happened on an Opportunity. Logging
// one never changes the Status, which is set explicitly; it only hints at the
// Status that likely comes next. Pure: callers write and commit the Company.
import type { z } from "zod";
import { LeadlineError } from "./errors.ts";
import { CHANNELS, MOVE_KINDS, type MoveSchema } from "./lib/move-schema.ts";
import {
  type Opportunity,
  type Pursued,
  requireOpenOpportunity,
  updateOpenOpportunity,
} from "./opportunity.ts";
import type { Staffed } from "./person.ts";
import { allowedStatuses, type Status } from "./transitions.ts";

export { CHANNELS, MOVE_KINDS };

export type Move = z.infer<typeof MoveSchema>;
export type MoveKind = Move["kind"];
export type Channel = (typeof CHANNELS)[number];

/** What `log` was given: the kind, plus whichever fields came with it. */
export interface MoveInput {
  readonly kind: MoveKind;
  /** `YYYY-MM-DD`; defaults to today. */
  readonly date?: string | undefined;
  /** A Person id on the Company. */
  readonly person?: string | undefined;
  readonly channel?: Channel | undefined;
  readonly text?: string | undefined;
  /** `applied` only, and required there. */
  readonly role?: string | undefined;
  /** `applied` only. */
  readonly url?: string | undefined;
  /** `interview` only, and required there. */
  readonly round?: number | undefined;
  /** `interview` only. */
  readonly interviewType?: string | undefined;
}

/**
 * What `logMove` did: `logged` the Move, or left the Company `unchanged`
 * because an identical one is already there. `suggest` is the Status the
 * Opportunity likely moves to next, for the user to approve.
 */
export interface LogResult<C> {
  readonly outcome: "logged" | "unchanged";
  readonly company: C;
  readonly opportunity: Opportunity;
  readonly move: Move;
  readonly suggest?: Status | undefined;
}

/**
 * Logs a Move on the Company's open Opportunity, dated today unless the input
 * says otherwise. Refuses a missing role on `applied` or round on `interview`,
 * the fields of another kind, and a Person the Company doesn't have. A Move
 * identical in date, kind, Person and text is a no-op.
 */
export function logMove<C extends Pursued & Staffed>(
  company: C,
  input: MoveInput,
  today: string,
): LogResult<C> {
  const open = requireOpenOpportunity(company);
  const move = buildMove(company.slug, input, today);
  if (move.person !== undefined) checkPerson(company, move.person);
  const suggest = suggestedStatus(open, move.kind);

  const same = open.moves.find(
    (each) =>
      each.date === move.date &&
      each.kind === move.kind &&
      each.person === move.person &&
      each.text === move.text,
  );
  if (same) {
    return {
      outcome: "unchanged",
      company,
      opportunity: open,
      move: same,
      suggest,
    };
  }

  const opportunity: Opportunity = { ...open, moves: [...open.moves, move] };
  return {
    outcome: "logged",
    company: updateOpenOpportunity(company, () => opportunity),
    opportunity,
    move,
    suggest,
  };
}

/** The Opportunity's Moves newest first; of two on one day, the later logged comes first. */
export function timeline(opportunity: Opportunity): Move[] {
  return opportunity.moves
    .map((move, logged) => ({ move, logged }))
    .sort((a, b) =>
      a.move.date === b.move.date
        ? b.logged - a.logged
        : b.move.date.localeCompare(a.move.date),
    )
    .map(({ move }) => move);
}

/** The flag that carries each kind-specific field, for refusals. */
const FLAG_OF = {
  role: "--role",
  url: "--url",
  round: "--round",
  interviewType: "--interview-type",
} as const;

function buildMove(slug: string, input: MoveInput, today: string): Move {
  const { kind } = input;
  const owner = (field: keyof typeof FLAG_OF) =>
    field === "role" || field === "url" ? "applied" : "interview";
  for (const field of Object.keys(FLAG_OF) as (keyof typeof FLAG_OF)[]) {
    if (input[field] !== undefined && owner(field) !== kind) {
      throw new LeadlineError(
        `${FLAG_OF[field]} is only for an ${owner(field)} Move, not ${kind}.`,
        [`Run \`leadline log ${slug} ${kind}\` without ${FLAG_OF[field]}`],
      );
    }
  }
  const shared = {
    date: input.date ?? today,
    ...(input.person !== undefined && { person: input.person }),
    ...(input.channel !== undefined && { channel: input.channel }),
    ...(input.text !== undefined && { text: input.text }),
  };
  if (kind === "applied") {
    if (input.role === undefined) {
      throw new LeadlineError(
        "An applied Move needs the role applied for: give --role <role>.",
        [`Run \`leadline log ${slug} applied --role <role> --url <url>\``],
      );
    }
    const { date, ...rest } = shared;
    return {
      date,
      kind,
      ...rest,
      role: input.role,
      ...(input.url !== undefined && { url: input.url }),
    };
  }
  if (kind === "interview") {
    if (input.round === undefined) {
      throw new LeadlineError(
        "An interview Move needs its round: give --round <n>.",
        [
          `Run \`leadline log ${slug} interview --round <n> --interview-type <type>\``,
        ],
      );
    }
    const { date, ...rest } = shared;
    return {
      date,
      kind,
      ...rest,
      round: input.round,
      ...(input.interviewType !== undefined && {
        interviewType: input.interviewType,
      }),
    };
  }
  const { date, ...rest } = shared;
  return { date, kind, ...rest };
}

function checkPerson(company: Pursued & Staffed, person: string): void {
  if (company.people.some(({ id }) => id === person)) return;
  const people = company.people.map(({ id }) => id).join(", ") || "none yet";
  throw new LeadlineError(
    `${company.slug} has no Person \`${person}\`; its People are ${people}.`,
    [
      `Run \`leadline show ${company.slug}\` to see its People`,
      `Run \`leadline person add ${company.slug} --name <name>\` to add someone`,
    ],
  );
}

/**
 * The Status a Move likely leads to: `reached` after the first outgoing Move,
 * `talking` after a reply, when the transitions allow it. Never applied here.
 */
function suggestedStatus(
  opportunity: Opportunity,
  kind: MoveKind,
): Status | undefined {
  if (
    (kind === "message" || kind === "applied") &&
    opportunity.status === "open"
  ) {
    return "reached";
  }
  if (
    kind === "reply" &&
    allowedStatuses(opportunity.status, opportunity.parkedFrom).includes(
      "talking",
    )
  ) {
    return "talking";
  }
  return undefined;
}
