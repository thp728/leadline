#!/usr/bin/env node
// The leadline bin: a thin wrapper over the dispatcher (ADR-0007).
import { run } from "./cli/run.ts";
import { calendarDate } from "./core/dates.ts";

const { stdout, exitCode } = await run(
  process.argv.slice(2),
  process.env,
  calendarDate(new Date()),
);
process.stdout.write(stdout);
process.exitCode = exitCode;
