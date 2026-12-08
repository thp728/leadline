// How Companies print: the list row every Company list shares, and the detail
// document `show` prints. Commands that list or show Companies reuse these, so
// the shapes the skill and tests pin live in one place (ADR-0004).
import { type Company, CompanySchema } from "../../core/company.ts";
import { LeadlineError } from "../../core/errors.ts";
import { type Move, timeline } from "../../core/move.ts";
import { openOpportunityOf } from "../../core/opportunity.ts";
import { matchesProfileRole, type Roles } from "../../core/roles.ts";
import type { Status } from "../../core/transitions.ts";
import { total, truncate } from "./output.ts";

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

/**
 * One Company as a list row with `columns`, `-` standing for a value it lacks.
 * `profileRoles`, the Profile's target roles, mark the `roles` column's matches.
 */
export function companyRow(
  company: Company,
  columns: readonly string[],
  profileRoles: readonly string[] = [],
): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const column of columns)
    row[column] = cell(company, column, profileRoles) ?? "-";
  return row;
}

function cell(
  company: Company,
  column: string,
  profileRoles: readonly string[],
): unknown {
  switch (column) {
    case "verdict":
      return company.verdict?.value ?? "unjudged";
    case "status":
      return openOpportunityOf(company)?.status;
    case "roles":
      return rolesSummary(company.roles, profileRoles);
    default:
      return column in company
        ? company[column as keyof Company]
        : company.facts[column]?.value;
  }
}

/**
 * The detail document for `show`: the Company, then every fact with its source
 * and date, then, once probed, its roles, marking those matching one of
 * `profileRoles`, and its latest probes, then the Verdict with its day and each
 * Criterion's reason, then the People and Opportunities. Text over the
 * truncation limit is cut unless `full`; `cut` says whether anything was, so
 * the caller can add a `--full` hint.
 */
export function companyDetail(
  company: Company,
  full: boolean,
  profileRoles: readonly string[] = [],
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
    ...(company.probes.length > 0 && probeDetail(company, profileRoles)),
    verdict: company.verdict
      ? {
          value: company.verdict.value,
          judgedOn: company.verdict.judgedOn,
          reasons: Object.entries(company.verdict.reasons).map(
            ([criterion, reason]) => ({ criterion, reason: shorten(reason) }),
          ),
        }
      : "unjudged",
    ...pursuitDetail(company, shorten),
  };
  return { detail, cut };
}

/**
 * The People, each with the source of their details, then the latest
 * Opportunity in full and any earlier ones in brief.
 */
function pursuitDetail(
  company: Company,
  shorten: (text: string) => string,
): Record<string, unknown> {
  const people = company.people.map((person) => ({
    id: person.id,
    name: person.name,
    role: person.role ?? "-",
    email: person.email ?? "-",
    handle: person.handle ?? "-",
    verified: person.verified,
    source: person.sources.at(-1)?.source ?? "-",
  }));
  const latest = company.opportunities.at(-1);
  if (!latest) return { people, opportunity: "none" };
  const opportunity: Record<string, unknown> = {
    id: latest.id,
    status: latest.status,
    openedOn: latest.openedOn,
  };
  if (latest.parkedUntil) {
    opportunity.parkedFrom = latest.parkedFrom;
    opportunity.parkedUntil = latest.parkedUntil;
  }
  if (latest.closedOn) {
    opportunity.closedOn = latest.closedOn;
    opportunity.closeReason = latest.closeReason
      ? shorten(latest.closeReason)
      : "-";
  }
  opportunity.nextAction = latest.nextAction
    ? {
        date: latest.nextAction.date,
        action: shorten(latest.nextAction.action),
      }
    : "none";
  opportunity.moves = timeline(latest).map((move) => moveRow(move, shorten));
  opportunity.links = latest.links;
  const earlier = company.opportunities.slice(0, -1).map((each) => ({
    id: each.id,
    status: each.status,
    openedOn: each.openedOn,
    closedOn: each.closedOn ?? "-",
    closeReason: each.closeReason ? shorten(each.closeReason) : "-",
  }));
  return earlier.length > 0
    ? { people, opportunity, earlierOpportunities: earlier }
    : { people, opportunity };
}

/**
 * One Move as a timeline row, with the same columns for every kind so the
 * timeline prints as one table: `detail` carries an application's role and
 * URL or an interview's round and type, and `-` stands for a value it lacks.
 */
export function moveRow(
  move: Move,
  shorten: (text: string) => string = (text) => text,
): Record<string, unknown> {
  const detail =
    move.kind === "applied"
      ? [move.role, move.url].filter(Boolean).join(", ")
      : move.kind === "interview"
        ? [`round ${move.round}`, move.interviewType].filter(Boolean).join(", ")
        : "-";
  return {
    date: move.date,
    kind: move.kind,
    person: move.person ?? "-",
    channel: move.channel ?? "-",
    detail,
    text: move.text === undefined ? "-" : shorten(move.text),
  };
}

/**
 * Every Opportunity at `status` across `companies`, as list rows: the
 * Company's slug, the Status and the Next action's date, `-` when none. `of`
 * counts every Opportunity, for the total.
 */
export function opportunityRows(
  companies: readonly Company[],
  status: Status,
): { rows: Record<string, unknown>[]; of: number } {
  const opportunities = companies.flatMap((company) =>
    company.opportunities.map((opportunity) => ({ company, opportunity })),
  );
  const rows = opportunities
    .filter(({ opportunity }) => opportunity.status === status)
    .map(({ company, opportunity }) => ({
      slug: company.slug,
      status: opportunity.status,
      next: opportunity.nextAction?.date ?? "-",
    }));
  return { rows, of: opportunities.length };
}

/** How many probes `show` prints, newest first. */
const PROBES_SHOWN = 3;

function probeDetail(
  company: Company,
  profileRoles: readonly string[],
): Record<string, unknown> {
  const { roles, probes } = company;
  const latest = probes.slice(-PROBES_SHOWN).reverse();
  return {
    roles:
      roles === null
        ? "none found yet"
        : {
            ...roles,
            items: roles.items.map((role) => ({
              ...role,
              matchesProfile: matchesProfileRole(role.title, profileRoles),
            })),
          },
    ...(probes.length > latest.length && {
      probesShown: total(latest.length, probes.length),
    }),
    probes: latest,
  };
}

/**
 * A Company's roles in a few words, such as `5 open, 2 matching`, where a
 * match is a role whose title names one of the Profile's `profileRoles`.
 * Undefined until a probe has found a board.
 */
export function rolesSummary(
  roles: Roles | null,
  profileRoles: readonly string[],
): string | undefined {
  if (roles === null) return undefined;
  const matching = roles.items.filter(({ title }) =>
    matchesProfileRole(title, profileRoles),
  ).length;
  return `${roles.items.length} open, ${matching} matching`;
}
