#!/usr/bin/env node
// The leadline bin. The command dispatcher (ADR-0007) replaces this body.
import { readFileSync } from "node:fs";

// One folder below the package root, from src/ in development and dist/ once built.
const packageJson = new URL("../package.json", import.meta.url);
const { version } = JSON.parse(readFileSync(packageJson, "utf8")) as {
  version: string;
};

if (process.argv[2] === "--version") {
  process.stdout.write(`${version}\n`);
} else {
  process.stdout.write("error: leadline has no commands yet\n");
  process.exitCode = 1;
}
