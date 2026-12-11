// The schemas of a Company's `roles` and `probes[]`, which `leadline probe`
// fills. They live apart from `roles.ts` so `company.ts` can embed them without
// an import cycle.
import { z } from "zod";
import { ProvenanceSchema, text } from "./provenance.ts";

/** The job boards a probe can read, each through its public JSON API. */
export const ATS = ["greenhouse", "ashby", "lever"] as const;

export const RoleSchema = z.strictObject({
  title: text,
  location: z.string().nullable(),
  url: z.string().nullable(),
});

/** Every open role on the Company's job board, with the board's source and fetch date. */
export const RolesSchema = z.strictObject({
  ats: z.enum(ATS),
  boardId: text,
  /** The Company's page that links the board. */
  foundOn: text,
  items: z.array(RoleSchema),
  ...ProvenanceSchema.shape,
  /** The board API the items were read from; never null, unlike other provenance. */
  url: text,
});

/** One probe of the Company's website: when, what it found, and in a sentence, how. */
export const ProbeSchema = z.strictObject({
  at: z.iso.datetime(),
  outcome: z.enum(["found", "no-board", "failed"]),
  detail: text,
});
