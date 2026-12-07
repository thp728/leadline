// The command table (ADR-0007). A new command is one file in this folder, plus
// its import and one line in the list here, each in alphabetical order.
import type { Command } from "./command.ts";
import { init } from "./init.ts";
import { sync } from "./sync.ts";

// biome-ignore format: one command per line, so commands added in parallel don't conflict
export const commands: readonly Command[] = [
  init,
  sync,
];
