import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const bin = fileURLToPath(new URL("../../leadline.ts", import.meta.url));

test("leadline --version prints the package version", () => {
  const stdout = execFileSync(process.execPath, [bin, "--version"], {
    encoding: "utf8",
  });
  expect(stdout).toBe("0.0.0\n");
});
