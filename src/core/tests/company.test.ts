// The Company record and `add`, the one way in for every source (ADR-0004):
// it dedupes by domain, gives a clashing slug -2 or -3, and records each source once.
import { describe, expect, test } from "vitest";
import {
  addCompany,
  COMPANY_SCHEMA_VERSION,
  type Company,
  type CompanySource,
  parseCompany,
} from "../company.ts";

const MANUAL: CompanySource = {
  source: "manual",
  url: null,
  fetchedAt: "2026-12-01T09:00:00.000Z",
};
const YC: CompanySource = {
  source: "yc",
  url: "https://yc.example/companies/acme-robotics",
  fetchedAt: "2026-12-02T09:00:00.000Z",
};

function added(
  companies: readonly Company[],
  name: string,
  website: string,
  source = MANUAL,
): Company {
  return addCompany(companies, { name, website, source }).company;
}

describe("addCompany", () => {
  test("adds a new Company at the current schemaVersion, with nothing judged or probed", () => {
    const result = addCompany([], {
      name: "Acme Robotics",
      website: "acme.example",
      source: MANUAL,
    });

    expect(result.outcome).toBe("added");
    expect(result.company).toEqual({
      schemaVersion: COMPANY_SCHEMA_VERSION,
      slug: "acme-robotics",
      name: "Acme Robotics",
      website: "https://acme.example",
      domain: "acme.example",
      sources: [MANUAL],
      facts: {},
      roles: null,
      probes: [],
      verdict: null,
      people: [],
      opportunities: [],
    });
  });

  test("the same domain from the same source changes nothing", () => {
    const acme = added([], "Acme Robotics", "acme.example");

    const result = addCompany([acme], {
      name: "Acme Robotics",
      website: "acme.example",
      source: { ...MANUAL, fetchedAt: "2026-12-05T09:00:00.000Z" },
    });

    expect(result).toEqual({ outcome: "unchanged", company: acme });
  });

  test("a URL with www., a path or a trailing slash dedupes to the same Company", () => {
    const acme = added([], "Acme Robotics", "acme.example");

    for (const website of [
      "https://www.acme.example/",
      "http://ACME.example/careers",
    ]) {
      const result = addCompany([acme], {
        name: "Acme",
        website,
        source: MANUAL,
      });
      expect(result.outcome).toBe("unchanged");
      expect(result.company.slug).toBe("acme-robotics");
    }
  });

  test("the same domain from a new source appends that source and keeps the rest", () => {
    const acme = added([], "Acme Robotics", "acme.example");

    const result = addCompany([acme], {
      name: "Acme Robotics Inc",
      website: "https://www.acme.example",
      source: YC,
    });

    expect(result.outcome).toBe("source-added");
    expect(result.company).toEqual({ ...acme, sources: [MANUAL, YC] });
  });

  test("a different domain whose name gives a taken slug gets -2, then -3", () => {
    const first = added([], "Acme", "acme.example");
    const second = added([first], "ACME", "acme-tools.example");
    const third = added([first, second], "Acme!", "acme-labs.example");

    expect([first.slug, second.slug, third.slug]).toEqual([
      "acme",
      "acme-2",
      "acme-3",
    ]);
  });

  test("refuses a website with no domain to dedupe on", () => {
    expect(() =>
      addCompany([], { name: "Acme", website: "not a domain", source: MANUAL }),
    ).toThrowErrorMatchingInlineSnapshot(
      `[LeadlineError: The website "not a domain" has no domain to file the Company under; give one such as acme.example.]`,
    );
  });

  test("refuses a name with no letters or digits to make a slug from", () => {
    expect(() =>
      addCompany([], { name: "!!!", website: "acme.example", source: MANUAL }),
    ).toThrowErrorMatchingInlineSnapshot(
      `[LeadlineError: The name "!!!" has no letters a-z or digits 0-9 to make a slug from, even with accents removed.]`,
    );
  });

  test("refuses a name with no Latin letters, saying so", () => {
    expect(() =>
      addCompany([], { name: "東京", website: "acme.example", source: MANUAL }),
    ).toThrowErrorMatchingInlineSnapshot(
      `[LeadlineError: The name "東京" has no letters a-z or digits 0-9 to make a slug from, even with accents removed.]`,
    );
  });

  test("slugs an accented name by its plain letters", () => {
    expect(added([], "Kōji Café", "koji.example").slug).toBe("koji-cafe");
  });
});

describe("addCompany with facts", () => {
  const fact = (value: string | number, from = YC) => ({ value, ...from });

  test("a new Company keeps the facts its source gave", () => {
    const result = addCompany([], {
      name: "Acme Robotics",
      website: "acme.example",
      source: YC,
      facts: { batch: fact("Fall 2026"), teamSize: fact(12) },
    });

    expect(result.outcome).toBe("added");
    expect(result.company.facts).toEqual({
      batch: fact("Fall 2026"),
      teamSize: fact(12),
    });
  });

  test("a new source on a known domain adds its new facts and keeps the existing ones", () => {
    const acme = addCompany([], {
      name: "Acme Robotics",
      website: "acme.example",
      source: MANUAL,
      facts: { teamSize: fact(9, MANUAL) },
    }).company;

    const result = addCompany([acme], {
      name: "Acme",
      website: "acme.example",
      source: YC,
      facts: { teamSize: fact(12), stage: fact("Seed") },
    });

    expect(result.outcome).toBe("source-added");
    expect(result.company.sources).toEqual([MANUAL, YC]);
    expect(result.company.facts).toEqual({
      teamSize: fact(9, MANUAL),
      stage: fact("Seed"),
    });
  });

  test("the same source with a fact it lacked before records that fact", () => {
    const acme = addCompany([], {
      name: "Acme Robotics",
      website: "acme.example",
      source: YC,
      facts: { batch: fact("Fall 2026") },
    }).company;

    const result = addCompany([acme], {
      name: "Acme Robotics",
      website: "acme.example",
      source: YC,
      facts: { batch: fact("Fall 2026"), stage: fact("Seed") },
    });

    expect(result.outcome).toBe("facts-added");
    expect(result.company.sources).toEqual([YC]);
    expect(Object.keys(result.company.facts)).toEqual(["batch", "stage"]);
  });

  test("the same source with only facts already recorded changes nothing", () => {
    const acme = addCompany([], {
      name: "Acme Robotics",
      website: "acme.example",
      source: YC,
      facts: { batch: fact("Fall 2026") },
    }).company;

    const result = addCompany([acme], {
      name: "Acme Robotics",
      website: "acme.example",
      source: YC,
      facts: { batch: fact("Spring 2027") },
    });

    expect(result).toEqual({ outcome: "unchanged", company: acme });
  });
});

describe("parseCompany", () => {
  const acme = added([], "Acme Robotics", "acme.example");

  test("reads a valid Company file", () => {
    expect(parseCompany(structuredClone(acme), "acme-robotics.json")).toEqual(
      acme,
    );
  });

  test("refuses a file with a newer schemaVersion, naming the file", () => {
    expect(() =>
      parseCompany(
        { ...acme, schemaVersion: COMPANY_SCHEMA_VERSION + 1 },
        "companies/acme-robotics.json",
      ),
    ).toThrowErrorMatchingInlineSnapshot(
      `[LeadlineError: companies/acme-robotics.json has schemaVersion 2, but this Leadline reads only up to 1, so upgrade Leadline.]`,
    );
  });

  test("refuses a fact with no source, naming the file and field", () => {
    expect(() =>
      parseCompany(
        { ...acme, facts: { stage: { value: "Seed" } } },
        "companies/acme-robotics.json",
      ),
    ).toThrowErrorMatchingInlineSnapshot(
      `[LeadlineError: companies/acme-robotics.json has a bad facts.stage.source: Invalid input: expected string, received undefined.]`,
    );
  });
});
