// The YC importer's source (ADR-0004, ADR-0006): reads the public YC directory
// mirror, keeps the Companies that pass the Profile's filters, and turns each
// into an `addCompany` input whose facts carry their source, URL and fetch time.
// It writes nothing; `leadline import yc` runs each input through `add`.
// Ported from v0's ycSource (commit 3cea98e, lib/ingest.mjs).
import { z } from "zod";
import type { AddCompanyInput, Fact } from "../core/company.ts";
import { LeadlineError } from "../core/errors.ts";
import type { Profile } from "../core/profile.ts";
import { domainOf } from "../core/slug.ts";
import type { Fetch } from "./fetch.ts";

/** The community mirror of YC's directory, refreshed daily: hiring Companies only. */
export const YC_HIRING_URL =
  "https://yc-oss.github.io/api/companies/hiring.json";
/** The same mirror's full directory, which `--all` reads. */
export const YC_ALL_URL = "https://yc-oss.github.io/api/companies/all.json";

const SOURCE = "yc";
const TIMEOUT_MS = 12_000;
const HEADERS = { "user-agent": "leadline (job-search research)" };

export interface YcImportOptions {
  /** The Profile whose filters apply, or `all` to skip every filter and read the full directory. */
  readonly filter: Profile | "all";
  /** At most this many Companies that pass the filters, newest batch first. */
  readonly limit: number;
  /** The fetch time every fact records, as an ISO timestamp. */
  readonly now: string;
  /** Injected by tests; unset means the global fetch. */
  readonly fetch?: Fetch | undefined;
}

export interface YcImport {
  /** The Companies that passed, newest batch first, ready for `addCompany`. */
  readonly candidates: readonly AddCompanyInput[];
  /** How many Companies the directory listed. */
  readonly read: number;
  /** Failed a filter, or had no name, website or YC page to file a Company under. */
  readonly filteredOut: number;
  /** Passed the filters but fell beyond the limit. */
  readonly overLimit: number;
}

const text = z.string().trim().min(1).nullish().catch(null);
const RowSchema = z.looseObject({
  name: text,
  slug: text,
  url: text,
  website: text,
  batch: text,
  team_size: z.number().nonnegative().nullish().catch(null),
  stage: text,
  all_locations: text,
  one_liner: text,
  isHiring: z.boolean().nullish().catch(null),
});
type Row = z.infer<typeof RowSchema>;

/** Reads the YC directory and returns the Companies to add, with counts that sum to `read`. */
export async function readYcDirectory(
  options: YcImportOptions,
): Promise<YcImport> {
  const url = options.filter === "all" ? YC_ALL_URL : YC_HIRING_URL;
  const rows = await fetchRows(url, options.fetch ?? fetch);
  const passed = rows
    .filter((row) => usable(row) && passes(row, options.filter))
    .sort(newestBatchFirst);
  const picked = passed.slice(0, options.limit);
  return {
    candidates: picked.map((row) => candidate(row, options.now)),
    read: rows.length,
    filteredOut: rows.length - passed.length,
    overLimit: passed.length - picked.length,
  };
}

async function fetchRows(url: string, fetchImpl: Fetch): Promise<Row[]> {
  const retry = "Run `leadline import yc` again later";
  let body: unknown;
  try {
    const response = await fetchImpl(url, {
      headers: HEADERS,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: "follow",
    });
    if (!response.ok) {
      throw new LeadlineError(
        `The YC directory at ${url} answered ${response.status}, so nothing was imported.`,
        [retry],
      );
    }
    body = await response.json();
  } catch (error) {
    if (error instanceof LeadlineError) throw error;
    throw new LeadlineError(
      `Leadline couldn't read the YC directory at ${url}, so nothing was imported: ${(error as Error).message}`,
      ["Check your connection", retry],
    );
  }
  const list = Array.isArray(body)
    ? body
    : (body as { companies?: unknown } | null)?.companies;
  if (!Array.isArray(list)) {
    throw new LeadlineError(
      `The YC directory at ${url} didn't return a list of Companies, so nothing was imported.`,
      [retry],
    );
  }
  return list.map((raw) => {
    const row = RowSchema.safeParse(raw);
    return row.success ? row.data : {};
  });
}

/** A row needs a name and website to file a Company under, and a YC page to source its facts. */
function usable(row: Row): boolean {
  return Boolean(row.name && domainOf(row.website ?? "") && ycPage(row));
}

/** The Company's YC page: the row's url, or one built from its slug. */
function ycPage(row: Row): string | undefined {
  if (row.url) return row.url;
  return row.slug
    ? `https://www.ycombinator.com/companies/${row.slug}`
    : undefined;
}

/**
 * The Profile's filters: team size within its range, a location containing any
 * of its locations (ignoring case; none listed means anywhere), and hiring.
 */
function passes(row: Row, filter: Profile | "all"): boolean {
  if (filter === "all") return true;
  const size = row.team_size;
  if (size == null || size < filter.size.min || size > filter.size.max) {
    return false;
  }
  if (row.isHiring === false) return false;
  const where = (row.all_locations ?? "").toLowerCase();
  return (
    filter.locations.length === 0 ||
    filter.locations.some((place) => where.includes(place.toLowerCase()))
  );
}

const SEASONS = ["winter", "spring", "summer", "fall"];
const SHORT_SEASONS: Record<string, string> = {
  w: "winter",
  x: "spring",
  s: "summer",
  f: "fall",
};

/** A batch such as `Fall 2026` or `W26` as a sortable number; 0 when it doesn't parse. */
function batchOrder(batch: string | null | undefined): number {
  const value = (batch ?? "").trim().toLowerCase();
  const long = value.match(/^(winter|spring|summer|fall)?\s*(\d{4})$/);
  if (long) return Number(long[2]) * 10 + SEASONS.indexOf(long[1] ?? "") + 1;
  const short = value.match(/^([wxsf])(\d{2})$/);
  if (short) {
    const season = SHORT_SEASONS[short[1] ?? ""] ?? "";
    return (2000 + Number(short[2])) * 10 + SEASONS.indexOf(season) + 1;
  }
  return 0;
}

function newestBatchFirst(a: Row, b: Row): number {
  return batchOrder(b.batch) - batchOrder(a.batch);
}

function candidate(row: Row, fetchedAt: string): AddCompanyInput {
  const from = { source: SOURCE, url: ycPage(row) ?? null, fetchedAt };
  const values: Record<string, string | number | null | undefined> = {
    batch: row.batch,
    teamSize: row.team_size,
    stage: row.stage,
    location: row.all_locations,
    oneLiner: row.one_liner,
  };
  const facts: Record<string, Fact> = {};
  for (const [name, value] of Object.entries(values)) {
    if (value != null) facts[name] = { value, ...from };
  }
  return {
    name: row.name ?? "",
    website: row.website ?? "",
    source: from,
    facts,
  };
}
