// The Profile (ADR-0003): what the user is looking for. One schema is both its
// type and its runtime check (ADR-0007), and it carries a schemaVersion (ADR-0008).
import { z } from "zod";
import { parseFile, refuseNewerSchema } from "./lib/validate.ts";

export const PROFILE_SCHEMA_VERSION = 1;

const text = z.string().trim().min(1);

const CriterionSchema = z.strictObject({
  id: z
    .string()
    .regex(
      /^[a-z0-9]+(-[a-z0-9]+)*$/,
      "use lowercase letters, digits and dashes",
    ),
  question: text,
});

export const ProfileSchema = z.strictObject({
  schemaVersion: z.literal(PROFILE_SCHEMA_VERSION),
  roles: z.array(text),
  size: z
    .strictObject({ min: z.int().nonnegative(), max: z.int().positive() })
    .refine(({ min, max }) => min <= max, "min must not exceed max"),
  locations: z.array(text),
  criteria: z
    .array(CriterionSchema)
    .min(1, "add at least one Criterion")
    .refine(
      (criteria) =>
        new Set(criteria.map(({ id }) => id)).size === criteria.length,
      "each Criterion needs its own id",
    ),
});

export type Profile = z.infer<typeof ProfileSchema>;
export type Criterion = z.infer<typeof CriterionSchema>;

/** Validates a parsed `profile.toml`, throwing a LeadlineError naming `file` and the field. */
export function parseProfile(raw: unknown, file: string): Profile {
  refuseNewerSchema(raw, PROFILE_SCHEMA_VERSION, file);
  return parseFile(ProfileSchema, raw, file);
}

/**
 * The starting Profile `init` writes. A template string rather than serialized
 * TOML, since serializing drops comments (ADR-0007). Every value is a
 * placeholder that names no real role, city or company.
 */
export const PROFILE_TEMPLATE = `# Your Leadline Profile: what you are looking for. Leadline reads it on every
# run, so edit it to describe your own search. Lines starting with # are comments.

# The version of this file's format. Leadline sets it; leave it as it is.
schemaVersion = ${PROFILE_SCHEMA_VERSION}

# The job titles you are targeting. probe, show and list mark the open roles that
# match one. The YC import doesn't use them: it filters on size, locations and hiring.
roles = ["Your target role", "Another role you would take"]

# The company headcount you want, from min to max people inclusive.
size = { min = 10, max = 200 }

# Where you can work: cities, regions or "Remote".
locations = ["Your city", "Remote"]

# Criteria: the questions a Verdict answers, one reason per Criterion. Each needs
# an id (lowercase letters, digits and dashes; keep it once Verdicts use it) and
# a question. Replace these three examples with your own.
[[criteria]]
id = "ownership"
question = "Would the role own a real problem end to end?"

[[criteria]]
id = "stage"
question = "Is the company at a stage worth joining now?"

[[criteria]]
id = "team"
question = "Would I learn from the people I'd work with?"
`;
