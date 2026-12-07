// How Companies print: the list row every Company list shares, and the detail
// document `show` prints. Commands that list or show Companies reuse these, so
// the shapes the skill and tests pin live in one place (ADR-0004).
import { type Company, CompanySchema } from "../../core/company.ts";
import { LeadlineError } from "../../core/errors.ts";
import { truncate } from "./output.ts";

/** The columns every Company list shows; `--fields` adds to them. */
export const COMPANY_COLUMNS = ["slug", "name", "verdict", "status"] as const;

const RECORD_FIELDS: readonly string[] = Object.keys(CompanySchema.shape);

/**
 * The columns for `--fields`: the defaults, then each requested name that is a
 * top-level Company field or a fact any of `companies` has. Throws naming the
 * names that are neither.
 */
export function companyColumns(
  companies: readonly Company[],
  requested: readonly string[],
): string[] {
  const facts = new Set(companies.flatMap(({ facts }) => Object.keys(facts)));
  const unknown = requested.filter(
    (name) => !RECORD_FIELDS.includes(name) && !facts.has(name),
  );
  if (unknown.length > 0) {
    const factList = [...facts].sort().join(", ") || "none yet";
    throw new LeadlineError(
      `--fields got ${unknown.map((name) => `\`${name}\``).join(", ")}, which no Company has as a field or fact; the fields are ${RECORD_FIELDS.join(", ")}, and the facts are ${factList}.`,
      ["Run `leadline list --fields website` to add a field to the list"],
    );
  }
  return [...new Set<string>([...COMPANY_COLUMNS, ...requested])];
}

/** One Company as a list row with `columns`, `-` standing for a value it lacks. */
export function companyRow(
  company: Company,
  columns: readonly string[],
): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const column of columns) row[column] = cell(company, column) ?? "-";
  return row;
}

function cell(company: Company, column: string): unknown {
  switch (column) {
    case "verdict":
      return company.verdict?.value ?? "unjudged";
    case "status":
      // The open Opportunity's Status; until Opportunities exist, none is open.
      return undefined;
    default:
      return column in company
        ? company[column as keyof Company]
        : company.facts[column]?.value;
  }
}

/**
 * The detail document for `show`: the Company, then every fact with its source
 * and date, then the Verdict with its day and each Criterion's reason. Text over the truncation limit is cut unless `full`; `cut` says
 * whether anything was, so the caller can add a `--full` hint.
 */
export function companyDetail(
  company: Company,
  full: boolean,
): { detail: Record<string, unknown>; cut: boolean } {
  let cut = false;
  const shorten = (text: string) => {
    const result = truncate(text, full);
    cut ||= result.cut;
    return result.text;
  };
  const detail = {
    slug: company.slug,
    name: shorten(company.name),
    website: company.website,
    sources: company.sources,
    facts: Object.entries(company.facts).map(([fact, { value, ...from }]) => ({
      fact,
      value: typeof value === "string" ? shorten(value) : value,
      ...from,
    })),
    verdict: company.verdict
      ? {
          value: company.verdict.value,
          judgedOn: company.verdict.judgedOn,
          reasons: Object.entries(company.verdict.reasons).map(
            ([criterion, reason]) => ({ criterion, reason: shorten(reason) }),
          ),
        }
      : "unjudged",
  };
  return { detail, cut };
}
