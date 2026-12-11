// A Person at a Company (ADR-0002): optional, unverified until a human confirms
// a contact detail (GLOSSARY.md), and every contact detail carries its source.
import { describe, expect, test } from "vitest";
import { LeadlineError } from "../errors.ts";
import { addPerson, type Person, PersonSchema } from "../person.ts";

const TEAM_PAGE = {
  source: "team-page",
  url: "https://acme.example/team",
  fetchedAt: "2026-12-07T09:00:00.000Z",
};

interface Staffed {
  readonly slug: string;
  readonly people: readonly Person[];
}

const company: Staffed = { slug: "acme-robotics", people: [] };
const NOW = "2026-12-07T09:00:00.000Z";

describe("addPerson", () => {
  test("adds an unverified Person with an id slugged from the name and its source", () => {
    const result = addPerson(
      company,
      {
        name: "Jane Doe",
        role: "Founder",
        email: "jane@acme.example",
        source: TEAM_PAGE,
      },
      NOW,
    );

    expect(result.outcome).toBe("added");
    expect(result.person).toEqual({
      id: "jane-doe",
      name: "Jane Doe",
      role: "Founder",
      handle: null,
      email: "jane@acme.example",
      verified: false,
      sources: [TEAM_PAGE],
    });
    expect(result.company.people).toEqual([result.person]);
    expect(PersonSchema.parse(result.person)).toEqual(result.person);
  });

  test("the same name, role, handle and email again is a no-op", () => {
    const input = { name: "Jane Doe", role: "Founder", source: TEAM_PAGE };
    const once = addPerson(company, input, NOW).company;

    const again = addPerson(
      once,
      {
        ...input,
        source: { ...TEAM_PAGE, fetchedAt: "2026-12-08T09:00:00.000Z" },
      },
      NOW,
    );

    expect(again.outcome).toBe("unchanged");
    expect(again.company).toBe(once);
    expect(again.person.id).toBe("jane-doe");
  });

  test("another Person with the same name gets -2", () => {
    const once = addPerson(
      company,
      {
        name: "Jane Doe",
        role: "Founder",
        source: TEAM_PAGE,
      },
      NOW,
    ).company;

    const result = addPerson(
      once,
      {
        name: "Jane Doe",
        role: "Engineer",
        source: TEAM_PAGE,
      },
      NOW,
    );

    expect(result.outcome).toBe("added");
    expect(result.person.id).toBe("jane-doe-2");
  });

  test("an email or handle needs an explicit source", () => {
    for (const detail of [
      { email: "jane@acme.example" },
      { handle: "@janedoe" },
    ]) {
      expect(() =>
        addPerson(company, { name: "Jane Doe", source: null, ...detail }, NOW),
      ).toThrow(
        "A Person's email or handle needs a source: give --source <label>.",
      );
    }
  });

  test("a name alone is recorded as added by hand", () => {
    const result = addPerson(
      company,
      { name: "Jane Doe", source: null },
      "2026-12-07T09:00:00.000Z",
    );

    expect(result.person.sources).toEqual([
      { source: "manual", url: null, fetchedAt: "2026-12-07T09:00:00.000Z" },
    ]);
  });

  test("a name with nothing to slug is refused", () => {
    expect(() =>
      addPerson(company, { name: "!!!", source: null }, NOW),
    ).toThrow(LeadlineError);
  });

  test("an accented name gets an id from its plain letters", () => {
    const { person } = addPerson(
      company,
      { name: "Zoë Marchetti-Ōta", source: null },
      NOW,
    );
    expect(person.id).toBe("zoe-marchetti-ota");
  });

  test("a name with no Latin letters is refused, saying so", () => {
    expect(() =>
      addPerson(company, { name: "東京", source: null }, NOW),
    ).toThrowErrorMatchingInlineSnapshot(
      `[LeadlineError: The name "東京" has no letters a-z or digits 0-9 to make a Person's id from, even with accents removed.]`,
    );
  });
});
