import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const bin = fileURLToPath(new URL("../../leadline.ts", import.meta.url));
// Read here rather than written out, so a release's version bump needs no test edit.
const { version } = JSON.parse(
  readFileSync(new URL("../../../package.json", import.meta.url), "utf8"),
) as { version: string };

test("leadline --version prints the package version", () => {
  const stdout = execFileSync(process.execPath, [bin, "--version"], {
    encoding: "utf8",
  });
  expect(stdout).toBe(`${version}\n`);
});
