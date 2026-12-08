import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { releaseTagError } from "./release-tag.ts";

test("a tag naming package.json's version is a release tag", () => {
  expect(releaseTagError("v0.1.0", "0.1.0")).toBeUndefined();
  expect(releaseTagError("v1.2.0-rc.1", "1.2.0-rc.1")).toBeUndefined();
});

test("a tag naming another version is refused, with the tag it needs", () => {
  expect(releaseTagError("v0.1.1", "0.1.0")).toBe(
    "release tag v0.1.1 doesn't match package.json's version 0.1.0. Tag v0.1.0, or bump the version and tag that.",
  );
});

test("a tag without the v prefix is refused", () => {
  expect(releaseTagError("0.1.0", "0.1.0")).toBe(
    "release tag 0.1.0 doesn't match package.json's version 0.1.0. Tag v0.1.0, or bump the version and tag that.",
  );
});

const script = fileURLToPath(new URL("./release-tag.ts", import.meta.url));
const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string };

function runScript(...args: string[]) {
  try {
    execFileSync(process.execPath, [script, ...args], { stdio: "pipe" });
    return { exitCode: 0, stderr: "" };
  } catch (error) {
    const { status, stderr } = error as { status: number; stderr: Buffer };
    return { exitCode: status, stderr: stderr.toString() };
  }
}

test("the script passes the repo's own version tag and refuses any other", () => {
  expect(runScript(`v${version}`)).toEqual({ exitCode: 0, stderr: "" });

  const refused = runScript("v999.0.0");
  expect(refused.exitCode).toBe(1);
  expect(refused.stderr).toContain("release tag v999.0.0 doesn't match");
});

test("the script refuses to run without a tag", () => {
  expect(runScript()).toEqual({
    exitCode: 1,
    stderr: "usage: node scripts/release-tag.ts <tag>\n",
  });
});
