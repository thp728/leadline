// What `pnpm pack` puts in the published tarball (ADR-0006): the built bin and
// the files npm shows, never source, tests, the Example data repo or the skill.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const root = fileURLToPath(new URL("..", import.meta.url));

function packedPaths(): string[] {
  // Packing runs prepack, which builds dist/, so this takes a few seconds.
  const output = execFileSync("pnpm", ["pack", "--dry-run", "--json"], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const { files } = JSON.parse(output) as { files: { path: string }[] };
  return files.map((file) => file.path);
}

test("the package holds dist/, the README, the licence and package.json only", () => {
  const paths = packedPaths();

  expect(paths.filter((path) => !path.startsWith("dist/")).sort()).toEqual([
    "LICENSE",
    "README.md",
    "package.json",
  ]);
  expect(paths).toContain("dist/leadline.js");
  expect(
    paths.filter(
      (path) =>
        path.startsWith("dist/") &&
        (!path.endsWith(".js") || path.includes("/tests/")),
    ),
  ).toEqual([]);
}, 60_000);
