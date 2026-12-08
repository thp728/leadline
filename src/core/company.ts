// The Company (ADR-0002): public facts, each with its own source and fetch date,
// plus where the Company came from. One file per Company, `companies/<slug>.json`
// (ADR-0003), carrying a schemaVersion (ADR-0008). `addCompany` is the one way in
// for every source (ADR-0004), and it dedupes by domain.
import { z } from "zod";
import { LeadlineError } from "./errors.ts";
import { ProbeSchema, RolesSchema } from "./lib/probe-schemas.ts";
import { ProvenanceSchema, text } from "./lib/provenance.ts";
import { parseFile, refuseNewerSchema } from "./lib/validate.ts";
import { VerdictSchema } from "./lib/verdict-schema.ts";
import { OpportunitySchema } from "./opportunity.ts";
import { PersonSchema } from "./person.ts";
import { domainOf, normalizeWebsite, slugify, unusedSlug } from "./slug.ts";

export const COMPANY_SCHEMA_VERSION = 1;

const FactSchema = z.strictObject({
  value: z.union([z.string(), z.number()]),
  ...ProvenanceSchema.shape,
});

export const CompanySchema = z.strictObject({
  schemaVersion: z.literal(COMPANY_SCHEMA_VERSION),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name: text,
  website: text,
  domain: text,
  sources: z.array(ProvenanceSchema).min(1),
  /** Keyed by fact name, such as `stage`, `teamSize`, `location`, `oneLiner` or `batch`. */
  facts: z.record(z.string(), FactSchema),
  /** The open roles on the Company's job board, from its latest successful probe; null until one finds a board. */
  roles: RolesSchema.nullable(),
  /** Every probe of the Company's website, oldest first, including those that found nothing or failed. */
  probes: z.array(ProbeSchema),
  /** Null until judged; `judge` overwrites it, and the Data repo's history keeps the old one. */
  verdict: VerdictSchema.nullable(),
  people: z.array(PersonSchema),
  opportunities: z.array(OpportunitySchema),
});

export type Company = z.infer<typeof CompanySchema>;
export type CompanySource = z.infer<typeof ProvenanceSchema>;
export type Fact = z.infer<typeof FactSchema>;

/** Validates a parsed Company file, throwing a LeadlineError naming `file` and the field. */
export function parseCompany(raw: unknown, file: string): Company {
  refuseNewerSchema(raw, COMPANY_SCHEMA_VERSION, file);
  return parseFile(CompanySchema, raw, file);
}

export interface AddCompanyInput {
  readonly name: string;
  readonly website: string;
  readonly source: CompanySource;
  /** Facts the source gives, keyed by name, each carrying its own provenance. */
  readonly facts?: Readonly<Record<string, Fact>>;
}

/**
 * What `add` did: `added` a new Company, `source-added` a new source to the
 * Company that owns the domain, `facts-added` facts that source hadn't given
 * before, or `unchanged` because that source already added it with those facts.
 * Only `unchanged` leaves nothing to write.
 */
export interface AddCompanyResult {
  readonly outcome: "added" | "source-added" | "facts-added" | "unchanged";
  readonly company: Company;
}

/**
 * Adds a Company to `companies`, or records a new source on the one that owns
 * the website's domain. A new Company whose name gives a taken slug gets `-2`,
 * then `-3`. On a known domain, facts it already has are kept and only new fact
 * names are added. Pure: the caller writes and commits the result.
 */
export function addCompany(
  companies: readonly Company[],
  input: AddCompanyInput,
): AddCompanyResult {
  const domain = domainOf(input.website.trim());
  if (!domain) {
    throw new LeadlineError(
      `The website "${input.website}" has no domain to file the Company under; give one such as acme.example.`,
      [
        "Run `leadline add <name> --website <url>` with the Company's own website",
      ],
    );
  }
  const facts = input.facts ?? {};
  const existing = companies.find((company) => company.domain === domain);
  if (existing) {
    const newFacts = Object.entries(facts).filter(
      ([name]) => !(name in existing.facts),
    );
    const merged = { ...existing.facts, ...Object.fromEntries(newFacts) };
    if (existing.sources.some(({ source }) => source === input.source.source)) {
      return newFacts.length === 0
        ? { outcome: "unchanged", company: existing }
        : { outcome: "facts-added", company: { ...existing, facts: merged } };
    }
    return {
      outcome: "source-added",
      company: {
        ...existing,
        sources: [...existing.sources, input.source],
        facts: merged,
      },
    };
  }

  const name = input.name.trim();
  const slug = slugify(name);
  if (!slug) {
    throw new LeadlineError(
      `The name "${input.name}" has no letters a-z or digits 0-9 to make a slug from, even with accents removed.`,
      [
        "Run `leadline add <name> --website <url>` with the Company's name in Latin letters",
      ],
    );
  }
  return {
    outcome: "added",
    company: {
      schemaVersion: COMPANY_SCHEMA_VERSION,
      slug: unusedSlug(slug, new Set(companies.map((company) => company.slug))),
      name,
      website: normalizeWebsite(input.website),
      domain,
      sources: [input.source],
      facts: { ...facts },
      roles: null,
      probes: [],
      verdict: null,
      people: [],
      opportunities: [],
    },
  };
}
