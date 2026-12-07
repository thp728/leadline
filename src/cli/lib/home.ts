// The home view, a bare `leadline` (ADR-0004): the executable's path, what
// Leadline is, and help[]. Due Next actions and parked Opportunities come later.
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { defineCommand } from "./command.ts";
import { commands } from "./commands.ts";
import { displayPath } from "./output.ts";

// The bin sits two folders up: src/leadline.ts in development, dist/leadline.js once built.
const here = fileURLToPath(import.meta.url);
const executable = fileURLToPath(
  new URL(`../../leadline${extname(here)}`, import.meta.url),
);

export const DESCRIPTION =
  "Leadline tracks a job search in your own Data repo: which Companies to pursue, where each one stands, and what to do next.";

export const home = defineCommand({
  name: "",
  hint: "Run `leadline` to see what's due",
  usage: "leadline [--data-dir <path>]",
  example: "leadline --json",
  flags: {},
  input: z.object({}),
  async handle(_input, { env }) {
    return {
      bin: displayPath(executable, env.HOME),
      description: DESCRIPTION,
      help: [
        ...commands.map((command) => command.hint),
        "Run `leadline <command> --help` to see a command's flags",
      ],
    };
  },
});
