// A Person at a Company (ADR-0002): someone the user might write to. Optional,
// since an Opportunity can exist with nobody named. A contact detail is never
// Verified until a human confirms it reaches them (GLOSSARY.md), and an email or
// handle always carries where it came from.
import { z } from "zod";
import { LeadlineError } from "./errors.ts";
import { type Provenance, ProvenanceSchema, text } from "./lib/provenance.ts";
import { slugify, unusedSlug } from "./slug.ts";

export const PersonSchema = z.strictObject({
  /** Slugged from the name, with `-2` for a second Person of the same name. */
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name: text,
  role: text.nullable(),
  handle: text.nullable(),
  email: z.email().nullable(),
  /** False until a human confirms the contact details reach this Person. */
  verified: z.boolean(),
  sources: z.array(ProvenanceSchema).min(1),
});

export type Person = z.infer<typeof PersonSchema>;

/** What these functions need of a Company, so they take and return a whole one. */
export interface Staffed {
  readonly slug: string;
  readonly people: readonly Person[];
}

export interface AddPersonInput {
  readonly name: string;
  readonly role?: string | undefined;
  readonly handle?: string | undefined;
  readonly email?: string | undefined;
  /** Where the Person came from; required when an email or handle is given. */
  readonly source: Provenance | null;
}

/**
 * Adds an unverified Person to the Company, or does nothing when one with the
 * same name, role, handle and email is already there. With no source, the
 * Person is recorded as added by hand at `now`. Pure: the caller writes and
 * commits the result.
 */
export function addPerson<C extends Staffed>(
  company: C,
  input: AddPersonInput,
  now: string,
): { outcome: "added" | "unchanged"; company: C; person: Person } {
  const name = input.name.trim();
  const role = input.role?.trim() || null;
  const handle = input.handle?.trim() || null;
  const email = input.email?.trim() || null;
  if ((handle || email) && !input.source) {
    throw new LeadlineError(
      "A Person's email or handle needs a source: give --source <label>.",
      [
        `Run \`leadline person add ${company.slug} --name <name> --email <email> --source <label>\``,
      ],
    );
  }
  const same = company.people.find(
    (person) =>
      person.name === name &&
      person.role === role &&
      person.handle === handle &&
      person.email === email,
  );
  if (same) return { outcome: "unchanged", company, person: same };

  const slug = slugify(name);
  if (!slug) {
    throw new LeadlineError(
      `The name "${input.name}" has no letters a-z or digits 0-9 to make a Person's id from, even with accents removed.`,
      [
        `Run \`leadline person add ${company.slug} --name <name>\` with the name in Latin letters`,
      ],
    );
  }
  const person: Person = {
    id: unusedSlug(slug, new Set(company.people.map(({ id }) => id))),
    name,
    role,
    handle,
    email,
    verified: false,
    sources: [input.source ?? { source: "manual", url: null, fetchedAt: now }],
  };
  return {
    outcome: "added",
    company: { ...company, people: [...company.people, person] },
    person,
  };
}
