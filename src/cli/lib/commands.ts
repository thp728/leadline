// The command table (ADR-0007). A new command is one file in this folder, plus
// its import and one line in the list here, each in alphabetical order.
import { add } from "./add.ts";
import type { Command } from "./command.ts";
import { importCommand } from "./import.ts";
import { init } from "./init.ts";
import { judge } from "./judge.ts";
import { link } from "./link.ts";
import { list } from "./list.ts";
import { log } from "./log.ts";
import { next } from "./next.ts";
import { open } from "./open.ts";
import { person } from "./person.ts";
import { probe } from "./probe.ts";
import { show } from "./show.ts";
import { status } from "./status.ts";
import { sync } from "./sync.ts";

// biome-ignore format: one command per line, so commands added in parallel don't conflict
export const commands: readonly Command[] = [
  add,
  importCommand,
  init,
  judge,
  link,
  list,
  log,
  next,
  open,
  person,
  probe,
  show,
  status,
  sync,
];
