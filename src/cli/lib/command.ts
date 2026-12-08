// The shape of one command in the table (ADR-0007). A command file exports one
// `defineCommand({...})` and `commands.ts` lists it; nothing else registers it.
import type { z } from "zod";
import type { Fetch } from "../../sources/fetch.ts";
import type { Document } from "./output.ts";

export interface Flag {
  readonly type: "string" | "boolean";
  /** Repeatable, such as `judge --reason`. Its value is then a string[]. */
  readonly multiple?: boolean;
  /** The value's placeholder in `--help`, such as `<url>`. */
  readonly value?: string;
  /** What the flag does, for `--help`. */
  readonly does: string;
}

/** What every handler gets besides its own input. */
export interface Context {
  readonly env: NodeJS.ProcessEnv;
  /** The user's local calendar day, `YYYY-MM-DD`. */
  readonly today: string;
  /** This run's moment as an ISO timestamp, the one every fetch time and probe time records. */
  readonly now: string;
  /** `--data-dir`, which every command accepts; pass it to `openDataRepo`. */
  readonly dataDir: string | undefined;
  /** The `fetch` sources use; unset means the real network. Tests pass a fake one. */
  readonly fetch?: Fetch | undefined;
}

export interface Command<Input = unknown> {
  /** The word after `leadline`, such as `init`. */
  readonly name: string;
  /** One help[] line pointing at this command, for the home view and unknown-command errors. */
  readonly hint: string;
  /** The `--help` usage line, such as `leadline add <name> --website <url>`. */
  readonly usage: string;
  /** One example invocation for `--help`. */
  readonly example: string;
  /** Positional argument names, in order. Each becomes an input field. */
  readonly positionals?: readonly string[];
  /** This command's own flags. `--data-dir`, `--json` and `--help` come with every command. */
  readonly flags: Readonly<Record<string, Flag>>;
  /** Validates the parsed flags and positionals, keyed by name. A failure exits 1, naming the field. */
  readonly input: z.ZodType<Input>;
  handle(input: Input, context: Context): Promise<Document>;
}

/**
 * The command as a user types it, such as `import yc` or `person add`: the words
 * of its usage line after `leadline`, up to the first placeholder or flag.
 */
export function fullName(command: Command): string {
  const words = command.usage.split(" ").slice(1);
  const end = words.findIndex((word) => /^[<[(-]/.test(word));
  return words.slice(0, end === -1 ? undefined : end).join(" ");
}

/** Declares a command, inferring its input type from its schema. */
export function defineCommand<Input>(command: Command<Input>): Command<Input> {
  return command;
}
