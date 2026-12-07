import { expect, test } from "vitest";
import { findDataFiles } from "./privacy-check.ts";

test("a Company file at the repo root is data", () => {
  expect(findDataFiles(["companies/acme.json"])).toEqual([
    "companies/acme.json",
  ]);
});

test("the same file inside the Example data repo is allowed", () => {
  expect(findDataFiles(["examples/data/companies/acme.json"])).toEqual([]);
});

test("a Profile or a v0 db.json anywhere outside examples/ is data", () => {
  expect(
    findDataFiles([
      "profile.toml",
      "notes/profile.toml",
      "data/db.json",
      "src/core/tests/db.json",
      "examples/data/profile.toml",
    ]),
  ).toEqual([
    "profile.toml",
    "notes/profile.toml",
    "data/db.json",
    "src/core/tests/db.json",
  ]);
});

test("a Company file in a nested companies folder is data", () => {
  expect(findDataFiles(["tmp/backup/companies/acme-robotics.json"])).toEqual([
    "tmp/backup/companies/acme-robotics.json",
  ]);
});

test("code and docs that only mention companies are not data", () => {
  expect(
    findDataFiles([
      "package.json",
      "src/core/companies.ts",
      "src/core/companies/schema.json",
      "docs/companies.json.md",
      "companies/README.md",
      "examplesx/companies/acme.json",
    ]),
  ).toEqual([
    "src/core/companies/schema.json",
    "examplesx/companies/acme.json",
  ]);
});
