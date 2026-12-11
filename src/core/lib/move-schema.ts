// The Move record's shape, here rather than in move.ts so that opportunity.ts
// can embed it and move.ts can update an Opportunity without an import cycle.
import { z } from "zod";
import { CalendarDateSchema } from "../dates.ts";
import { text } from "./provenance.ts";

export const MOVE_KINDS = [
  "message",
  "reply",
  "applied",
  "interview",
  "offer",
  "rejected",
  "note",
] as const;

export const CHANNELS = ["email", "linkedin", "x", "phone", "other"] as const;

type Kind = (typeof MOVE_KINDS)[number];

/** The local calendar day it happened, `YYYY-MM-DD`, then the kind. */
const dated = <K extends Kind>(kind: K) => ({
  date: CalendarDateSchema,
  kind: z.literal(kind),
});

/** What every Move may carry: who, how, and what was said. */
const base = {
  /** A Person id on the same Company. */
  person: text.optional(),
  channel: z.enum(CHANNELS).optional(),
  /** What was said; a sent message keeps its text so a follow-up can quote it. */
  text: text.optional(),
};

const plain = (kind: Exclude<Kind, "applied" | "interview">) =>
  z.strictObject({ ...dated(kind), ...base });

/** Each kind may carry only its own fields: a role and URL on `applied`, a round and type on `interview`. */
export const MoveSchema = z.discriminatedUnion("kind", [
  plain("message"),
  plain("reply"),
  z.strictObject({
    ...dated("applied"),
    ...base,
    role: text,
    url: z.url().optional(),
  }),
  z.strictObject({
    ...dated("interview"),
    ...base,
    round: z.number().int().positive(),
    interviewType: text.optional(),
  }),
  plain("offer"),
  plain("rejected"),
  plain("note"),
]);
