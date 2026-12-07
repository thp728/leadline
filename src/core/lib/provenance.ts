// Provenance (AGENTS.md): every fact and contact detail records where it came
// from and when. Shared by the Company and the Person.
import { z } from "zod";

export const text = z.string().trim().min(1);

/** Where something came from: a source label such as `manual` or `yc`, its URL if any, and when. */
export const ProvenanceSchema = z.strictObject({
  source: text,
  url: z.string().nullable(),
  fetchedAt: z.iso.datetime(),
});

export type Provenance = z.infer<typeof ProvenanceSchema>;
