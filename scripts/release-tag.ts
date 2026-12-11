// Refuses a release tag that doesn't name package.json's version (ADR-0006).
//
//   node scripts/release-tag.ts v0.1.0    exits 0 when package.json's version is 0.1.0
//
// The release workflow runs it on the pushed tag before anything is published.
// Exits 1 with the reason otherwise.
import { readFileSync } from "node:fs";

/** Returns why `tag` can't release `version`, or undefined when it is `v<version>`. */
export function releaseTagError(
  tag: string,
  version: string,
): string | undefined {
  const expected = `v${version}`;
  if (tag === expected) return undefined;
  return `release tag ${tag} doesn't match package.json's version ${version}. Tag ${expected}, or bump the version and tag that.`;
}

if (import.meta.main) {
  const tag = process.argv[2];
  if (tag === undefined) {
    console.error("usage: node scripts/release-tag.ts <tag>");
    process.exitCode = 1;
  } else {
    const { version } = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ) as { version: string };
    const error = releaseTagError(tag, version);
    if (error !== undefined) {
      console.error(error);
      process.exitCode = 1;
    }
  }
}
