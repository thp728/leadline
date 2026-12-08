// The home view, a bare `leadline` (ADR-0004): the executable's path, what
// Leadline is, what's due today, and help[] for choosing. With no Data repo at
// the default location it still prints the header and says how to make one; an
// explicit setting that's missing or wrong is an error, as for every command.
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { LeadlineError } from "../../core/errors.ts";
import { homeView } from "../../core/home.ts";
import { readCompanies } from "../../data/companies.ts";
import {
  type DataRepo,
  locateDataRepo,
  openDataRepo,
} from "../../data/data-repo.ts";
import { defineCommand, fullName } from "./command.ts";
import { commands } from "./commands.ts";
import { displayPath } from "./output.ts";

// The bin sits two folders up: src/leadline.ts in development, dist/leadline.js once built.
const here = fileURLToPath(import.meta.url);
const executable = fileURLToPath(
  new URL(`../../leadline${extname(here)}`, import.meta.url),
);

export const DESCRIPTION =
  "Leadline tracks a job search in your own Data repo: which Companies to pursue, where each one stands, and what to do next.";

const CHOOSING = [
  "Run `leadline list --unjudged` to see the Companies not yet judged",
  "Run `leadline list --verdict strong` to choose which strong Companies to pursue",
];

export const home = defineCommand({
  name: "",
  hint: "Run `leadline` to see what's due",
  usage: "leadline [--data-dir <path>]",
  example: "leadline --json",
  flags: {},
  input: z.object({}),
  async handle(_input, { env, today, dataDir }) {
    const header = {
      bin: displayPath(executable, env.HOME),
      description: DESCRIPTION,
    };
    const commandsHint = `Run \`leadline <command> --help\` to see a command's flags; the commands are ${commands.map(fullName).join(", ")}`;

    // A bad machine config throws here, like it does for every other command.
    const { via } = await locateDataRepo(dataDir, env);
    let repo: DataRepo;
    try {
      repo = await openDataRepo(dataDir, env);
    } catch (error) {
      // A first run has no Data repo at the default location yet: that's the
      // home view's news, not an error. An explicit setting that's wrong is one.
      if (!(error instanceof LeadlineError) || via !== "default") throw error;
      return {
        ...header,
        dataRepo: error.message,
        help: [...error.help, commandsHint],
      };
    }

    const { due } = homeView(await readCompanies(repo), today);
    if (due.length === 0) {
      return {
        ...header,
        due: [],
        empty: "Nothing is due today.",
        help: [...CHOOSING, commandsHint],
      };
    }
    return {
      ...header,
      due,
      help: [
        "Run `leadline show <slug>` to see where a due Opportunity stands",
        "Run `leadline next <slug> <action> --date <YYYY-MM-DD>` to set its next one once it's done",
        ...CHOOSING,
        commandsHint,
      ],
    };
  },
});
