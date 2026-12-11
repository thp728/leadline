// Slugs and domains, the keys every Company is filed and deduped by. The cases
// are v0's (commit 3cea98e, test/core.test.mjs), ported.
import { describe, expect, test } from "vitest";
import {
  domainOf,
  normalizeWebsite,
  SlugSchema,
  slugify,
  unusedSlug,
} from "../slug.ts";

describe("slugify", () => {
  test.each([
    [
      "derives a kebab-case slug from a company name",
      "Northwind AI",
      "northwind-ai",
    ],
    ["keeps a single-word name intact", "Zephyr", "zephyr"],
    ["lowercases words joined by case alone", "QuestHarbor", "questharbor"],
    ["turns an ampersand into the word and", "A & B", "a-and-b"],
    [
      "trims leading and trailing punctuation",
      "  --Hello, World!!  ",
      "hello-world",
    ],
    ["caps the slug at 64 characters", "a".repeat(70), "a".repeat(64)],
    ["returns an empty slug for no name", "", ""],
    [
      "folds accented letters to their plain ones",
      "Zoë Marchetti-Ōta",
      "zoe-marchetti-ota",
    ],
    ["folds an accent on a capital", "Ångström Élan", "angstrom-elan"],
    ["returns an empty slug for a name with no Latin letters", "東京", ""],
  ])("%s", (_name, input, expected) => {
    expect(slugify(input)).toBe(expected);
  });

  test("derives the same slug for the same name in any case", () => {
    expect(slugify("northwind ai")).toBe(slugify("Northwind AI"));
  });
});

describe("domainOf", () => {
  test.each([
    [
      "strips the scheme, www and path",
      "https://www.Northwind.example/careers",
      "northwind.example",
    ],
    ["accepts a bare host", "northwind.example", "northwind.example"],
    [
      "accepts a www host without a scheme",
      "www.northwind.example",
      "northwind.example",
    ],
    ["lowercases the host", "HTTPS://NORTHWIND.EXAMPLE", "northwind.example"],
    ["ignores a trailing slash", "https://quill.example/", "quill.example"],
    ["returns empty for no website", "", ""],
    ["returns empty for an unparseable website", "not a domain", ""],
  ])("%s", (_name, input, expected) => {
    expect(domainOf(input)).toBe(expected);
  });

  test("derives the same domain for www. and bare hosts, over http or https", () => {
    expect(domainOf("www.northwind.example")).toBe("northwind.example");
    expect(domainOf("https://www.northwind.example")).toBe(
      domainOf("http://northwind.example"),
    );
  });
});

describe("normalizeWebsite", () => {
  test.each([
    ["adds https:// to a bare host", "acme.example", "https://acme.example"],
    ["keeps an http:// scheme", "http://acme.example", "http://acme.example"],
    [
      "drops trailing slashes",
      "https://www.acme.example//",
      "https://www.acme.example",
    ],
    ["trims whitespace", "  acme.example/  ", "https://acme.example"],
    ["returns empty for no website", "", ""],
  ])("%s", (_name, input, expected) => {
    expect(normalizeWebsite(input)).toBe(expected);
  });
});

describe("unusedSlug", () => {
  test("keeps the slug when no Company has it", () => {
    expect(unusedSlug("acme", new Set(["northwind-ai"]))).toBe("acme");
  });

  test("adds -2, then -3, when the slug is taken", () => {
    expect(unusedSlug("acme", new Set(["acme"]))).toBe("acme-2");
    expect(unusedSlug("acme", new Set(["acme", "acme-2"]))).toBe("acme-3");
  });
});

describe("SlugSchema", () => {
  test.each(["northwind-ai", "zephyr", "acme-2"])("accepts %s", (slug) => {
    expect(SlugSchema.safeParse(slug).success).toBe(true);
  });

  test.each(["Northwind", "north--wind", "-acme", "acme-", "", "zoë"])(
    "refuses %j, saying what a slug is made of",
    (slug) => {
      expect(SlugSchema.safeParse(slug).error?.issues[0]?.message).toBe(
        "use lowercase letters, digits and dashes",
      );
    },
  );
});
