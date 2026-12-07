// The Verdict record's shape, here rather than in verdict.ts so that company.ts
// can embed it and verdict.ts can take a Company without an import cycle.
import { z } from "zod";

export const VERDICT_VALUES = ["strong", "maybe", "no"] as const;

/** The reason that records a Criterion nobody can answer yet, such as pay before a conversation. */
export const UNKNOWN_REASON = "unknown";

export const VerdictSchema = z.strictObject({
  value: z.enum(VERDICT_VALUES),
  /** The local calendar day it was judged, `YYYY-MM-DD`. */
  judgedOn: z.iso.date(),
  /** One reason per Profile Criterion id, in the Profile's order. */
  reasons: z.record(
    z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    z.string().trim().min(1),
  ),
});
