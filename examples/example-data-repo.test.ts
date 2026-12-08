// The Example data repo stays complete (ticket #19, spec #11): every Status,
// Verdict and Move kind, and each case tests and the demo lean on, read through
// the same readers every command uses, so each file also passes schema validation.
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { beforeAll, describe, expect, test } from "vitest";
import type { Company } from "../src/core/company.ts";
import { MOVE_KINDS } from "../src/core/move.ts";
import type { Opportunity } from "../src/core/opportunity.ts";
import type { Profile } from "../src/core/profile.ts";
import { isClosed, STATUSES } from "../src/core/transitions.ts";
import { UNKNOWN_REASON, VERDICT_VALUES } from "../src/core/verdict.ts";
import { readCompanies } from "../src/data/companies.ts";
import { readProfile } from "../src/data/profile.ts";
import { EXAMPLE_TODAY, exampleDataRepo } from "./example-data-repo.ts";

let dir: string;
let profile: Profile;
let companies: Company[];

beforeAll(async () => {
  dir = await exampleDataRepo();
  profile = await readProfile({ dir });
  companies = await readCompanies({ dir });
});

const opportunities = (): Opportunity[] =>
  companies.flatMap((company) => company.opportunities);

/** The Next action dates of Opportunities still in play, closed ones aside. */
const nextActionDates = (): string[] =>
  opportunities()
    .filter(({ status }) => !isClosed(status))
    .flatMap(({ nextAction }) => (nextAction ? [nextAction.date] : []));

const parkedUntil = (): string[] =>
  opportunities().flatMap(({ parkedUntil }) =>
    parkedUntil ? [parkedUntil] : [],
  );

/** Every piece of free text a user or source wrote: names, facts, reasons, Move texts. */
const texts = (): string[] =>
  companies.flatMap((company) => [
    company.name,
    ...Object.values(company.facts).map(({ value }) => String(value)),
    ...Object.values(company.verdict?.reasons ?? {}),
    ...company.people.map(({ name }) => name),
    ...company.opportunities.flatMap(({ moves }) =>
      moves.flatMap(({ text }) => (text ? [text] : [])),
    ),
  ]);

describe("the Example data repo", () => {
  test("every Company file and the Profile pass schema validation", async () => {
    const files = await readdir(join(dir, "companies"));

    expect(companies).toHaveLength(files.length);
    expect(profile.criteria.length).toBeGreaterThan(0);
  });

  test("holds 15 to 20 Companies", () => {
    expect(companies.length).toBeGreaterThanOrEqual(15);
    expect(companies.length).toBeLessThanOrEqual(20);
  });

  test.each(STATUSES)("has an Opportunity at %s", (status) => {
    expect(opportunities().map((o) => o.status)).toContain(status);
  });

  test.each(VERDICT_VALUES)("has a %s Verdict", (value) => {
    expect(companies.map(({ verdict }) => verdict?.value)).toContain(value);
  });

  test.each(MOVE_KINDS)("has a %s Move", (kind) => {
    expect(
      opportunities().flatMap(({ moves }) => moves.map((m) => m.kind)),
    ).toContain(kind);
  });

  const cases: [string, () => boolean][] = [
    ["an unjudged Company", () => companies.some((c) => c.verdict === null)],
    [
      "a Verdict with an unknown reason",
      () =>
        companies.some((c) =>
          Object.values(c.verdict?.reasons ?? {}).includes(UNKNOWN_REASON),
        ),
    ],
    [
      "a Company with no Opportunity",
      () => companies.some((c) => c.opportunities.length === 0),
    ],
    [
      "a closed and reopened Company",
      () =>
        companies.some((c) => {
          const latest = c.opportunities.at(-1);
          return (
            latest !== undefined &&
            !isClosed(latest.status) &&
            c.opportunities.slice(0, -1).some((o) => isClosed(o.status))
          );
        }),
    ],
    [
      "an Opportunity with no Person",
      () =>
        companies.some(
          (c) => c.people.length === 0 && c.opportunities.length > 0,
        ),
    ],
    [
      "two overdue Next actions on different dates",
      () =>
        new Set(nextActionDates().filter((date) => date < EXAMPLE_TODAY))
          .size >= 2,
    ],
    [
      "a Next action due on example today",
      () => nextActionDates().includes(EXAMPLE_TODAY),
    ],
    [
      "a future Next action",
      () => nextActionDates().some((date) => date > EXAMPLE_TODAY),
    ],
    [
      "a parked Opportunity whose return date has arrived",
      () => parkedUntil().some((date) => date <= EXAMPLE_TODAY),
    ],
    [
      "a parked Opportunity whose return date hasn't arrived",
      () => parkedUntil().some((date) => date > EXAMPLE_TODAY),
    ],
    [
      "a failed probe",
      () => companies.some((c) => c.probes.some((p) => p.outcome === "failed")),
    ],
    [
      "a Company with roles",
      () => companies.some((c) => (c.roles?.items.length ?? 0) > 0),
    ],
    [
      "a Person with an unverified email",
      () =>
        companies.some((c) =>
          c.people.some((p) => p.email !== null && !p.verified),
        ),
    ],
    ["long text", () => texts().some((text) => text.length >= 280)],
    // biome-ignore lint/suspicious/noControlCharactersInRegex: the ASCII range is the point
    ["Unicode text", () => texts().some((text) => /[^\x00-\x7f]/.test(text))],
  ];

  test.each(cases)("has %s", (_name, holds) => {
    expect(holds()).toBe(true);
  });
});

describe("the Example data repo holds together", () => {
  test("every Verdict gives one reason per Profile Criterion, in its order", () => {
    const ids = profile.criteria.map(({ id }) => id);
    for (const { slug, verdict } of companies) {
      if (verdict)
        expect([slug, Object.keys(verdict.reasons)]).toEqual([slug, ids]);
    }
  });

  test("every Move names only a Person on its own Company", () => {
    for (const company of companies) {
      const people = company.people.map(({ id }) => id);
      for (const { moves } of company.opportunities) {
        for (const { person } of moves) {
          if (person) expect(people).toContain(person);
        }
      }
    }
  });

  test("a Company has at most one Opportunity not closed, and it is the latest", () => {
    for (const { slug, opportunities } of companies) {
      const notClosed = opportunities.filter(({ status }) => !isClosed(status));
      expect([slug, notClosed.length <= 1]).toEqual([slug, true]);
      if (notClosed[0]) expect(opportunities.at(-1)).toBe(notClosed[0]);
    }
  });

  test("nothing has happened after example today", () => {
    const past = companies.flatMap((company) => [
      ...(company.verdict ? [company.verdict.judgedOn] : []),
      ...company.opportunities.flatMap((o) => [
        o.openedOn,
        ...(o.closedOn ? [o.closedOn] : []),
        ...o.moves.map(({ date }) => date),
      ]),
    ]);
    expect(past.filter((date) => date > EXAMPLE_TODAY)).toEqual([]);
  });
});
