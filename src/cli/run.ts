// The dispatcher (ADR-0007): finds the command, parses its flags strictly,
// validates them, runs the handler and renders the result. Exit 0 on success,
// 1 on an error, 2 on an unknown command or flag, a misplaced or repeated flag,
// or a line that doesn't parse.
// Nothing prompts, and stderr carries only debug output.
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { LeadlineError } from "../core/errors.ts";
import {
  type Command,
  type Context,
  type Flag,
  fullName,
} from "./lib/command.ts";
import { commands } from "./lib/commands.ts";
import { home } from "./lib/home.ts";
import { type Document, errorDocument, render } from "./lib/output.ts";

/**
 * What a test may swap out. The bin passes none, so sources reach the real
 * network and `now` is the clock's time when the run starts.
 */
export type RunOptions = Partial<Pick<Context, "fetch" | "now">>;

export interface RunResult {
  readonly stdout: string;
  readonly exitCode: 0 | 1 | 2;
}

/**
 * Flags every command accepts, before or after the command (ADR-0007), listed
 * after its own in `--help`. Only these may come before the command.
 */
const COMMON_FLAGS: Readonly<Record<string, Flag>> = {
  "data-dir": {
    type: "string",
    value: "<path>",
    does: "Use the Data repo in this folder",
  },
  json: { type: "boolean", does: "Print JSON instead of TOON" },
  help: { type: "boolean", does: "Show this help" },
};

// Two folders up: the package root, from src/cli/ in development and dist/cli/ once built.
const { version } = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
) as { version: string };

/**
 * Runs one `leadline` command line. `argv` excludes node and the script, `env`
 * is the environment the lookup and Git read, and `today` is the user's local
 * day as `YYYY-MM-DD`.
 */
export async function run(
  argv: readonly string[],
  env: NodeJS.ProcessEnv,
  today: string,
  options: RunOptions = {},
): Promise<RunResult> {
  if (argv.length === 1 && argv[0] === "--version") {
    return { stdout: `${version}\n`, exitCode: 0 };
  }
  const json = argv.includes("--json");
  const fail = (exitCode: 1 | 2, message: string, help: readonly string[]) => ({
    stdout: render(errorDocument(message, help), json),
    exitCode,
  });

  const { at, misplaced } = splitLine(argv);
  const first = argv[at];
  const command =
    first === undefined
      ? home
      : commands.find((candidate) => candidate.name === first);
  if (command === undefined) {
    return fail(
      2,
      `leadline has no command \`${first}\`; its commands are ${list(commands.map(fullName))}.`,
      [...commands.map(({ hint }) => hint)],
    );
  }
  if (misplaced !== undefined && Object.hasOwn(command.flags, misplaced)) {
    const name = fullName(command);
    return fail(
      2,
      `--${misplaced} belongs after \`${name}\`, as in \`leadline ${name} --${misplaced}\`; only ${list(Object.keys(COMMON_FLAGS).map((flag) => `--${flag}`))} go before the command.`,
      [helpHint(command)],
    );
  }

  const parsed = parseLine(command, [
    ...argv.slice(0, at),
    ...argv.slice(at + 1),
  ]);
  if ("error" in parsed) return fail(2, parsed.error, [helpHint(command)]);
  const { values, positionals } = parsed;
  if (values.help)
    return { stdout: render(helpDocument(command), json), exitCode: 0 };

  const fields: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(values)) {
    if (!(name in COMMON_FLAGS)) fields[name] = value;
  }
  (command.positionals ?? []).forEach((name, i) => {
    fields[name] = positionals[i];
  });
  const input = command.input.safeParse(fields);
  if (!input.success) {
    const [issue] = input.error.issues;
    const field = issue?.path.join(".");
    return fail(
      1,
      `${commandLine(command)} got a bad ${field || "input"}: ${issue?.message ?? "invalid"}.`,
      [helpHint(command)],
    );
  }

  try {
    const dataDir = values["data-dir"];
    const document: Document = await command.handle(input.data, {
      env,
      today,
      now: options.now ?? new Date().toISOString(),
      dataDir: typeof dataDir === "string" ? dataDir : undefined,
      fetch: options.fetch,
    });
    return { stdout: render(document, json), exitCode: 0 };
  } catch (error) {
    if (error instanceof LeadlineError)
      return fail(1, error.message, error.help);
    process.stderr.write(`${(error as Error).stack ?? String(error)}\n`);
    return fail(
      1,
      `Leadline hit an unexpected error: ${(error as Error).message}`,
      [
        "Run the command again; if it fails the same way, report it at https://github.com/thp728/leadline/issues",
      ],
    );
  }
}

/**
 * Finds the command word, `at`; past the end means the home view. The global
 * flags, and the value of each that takes one, may come before it. Any other
 * flag there is `misplaced`, and since whether it takes a value is unknown,
 * the command is then the first later word that names one.
 */
function splitLine(argv: readonly string[]): {
  at: number;
  misplaced: string | undefined;
} {
  let at = 0;
  while (argv[at]?.startsWith("-")) {
    const [name = "", value] = (argv[at] ?? "").replace(/^-+/, "").split("=");
    if (!Object.hasOwn(COMMON_FLAGS, name)) {
      const named = argv.findIndex(
        (word, i) => i > at && commands.some(({ name }) => name === word),
      );
      return { at: named === -1 ? argv.length : named, misplaced: name };
    }
    at += COMMON_FLAGS[name]?.type === "string" && value === undefined ? 2 : 1;
  }
  return { at, misplaced: undefined };
}

type ParsedLine =
  | { values: Record<string, unknown>; positionals: string[] }
  | { error: string };

/** Parses flags strictly (ADR-0007), turning each parse failure into one sentence. */
function parseLine(command: Command, args: readonly string[]): ParsedLine {
  const flags = { ...command.flags, ...COMMON_FLAGS };
  const options = Object.fromEntries(
    Object.entries(flags).map(([name, flag]) => [
      name,
      { type: flag.type, multiple: flag.multiple ?? false },
    ]),
  );
  const accepted = (command.positionals ?? []).length;
  try {
    const { values, positionals, tokens } = parseArgs({
      args: [...args],
      options,
      strict: true,
      allowPositionals: true,
      tokens: true,
    });
    const repeated = givenTwice(tokens, flags);
    if (repeated !== undefined) {
      return {
        error: `${commandLine(command)} got --${repeated} twice; give it once.`,
      };
    }
    if (positionals.length > accepted) {
      return {
        error:
          accepted === 0
            ? `${commandLine(command)} takes no arguments, but got \`${positionals[0]}\`.`
            : `${commandLine(command)} takes ${accepted} argument${accepted === 1 ? "" : "s"}, ${list(command.positionals?.map((name) => `<${name}>`) ?? [])}, but got ${positionals.length}.`,
      };
    }
    return { values, positionals };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ERR_PARSE_ARGS_UNKNOWN_OPTION") {
      // A lenient pass finds which flag it was, without parsing Node's message.
      const { tokens } = parseArgs({
        args: [...args],
        options,
        strict: false,
        allowPositionals: true,
        tokens: true,
      });
      const unknown = tokens.find(
        (token) => token.kind === "option" && !(token.name in options),
      );
      const flag = unknown?.kind === "option" ? unknown.rawName : "that flag";
      return {
        error: `${commandLine(command)} has no flag ${flag}; it accepts ${list(Object.keys(flags).map((name) => `--${name}`))}.`,
      };
    }
    if (code?.startsWith("ERR_PARSE_ARGS_")) {
      return { error: `${commandLine(command)}: ${(error as Error).message}` };
    }
    throw error;
  }
}

/**
 * The first flag that isn't `multiple` yet appears more than once, wherever on
 * the line. Refusing it, rather than letting the last one win as `parseArgs`
 * would, is the whole rule: drop the call to make it last-wins.
 */
function givenTwice(
  tokens: readonly { kind: string; name?: string }[],
  flags: Readonly<Record<string, Flag>>,
): string | undefined {
  const seen = new Set<string>();
  for (const token of tokens) {
    if (token.kind !== "option" || token.name === undefined) continue;
    if (seen.has(token.name) && !flags[token.name]?.multiple) return token.name;
    seen.add(token.name);
  }
  return undefined;
}

function helpDocument(command: Command): Record<string, unknown> {
  const flags = { ...command.flags, ...COMMON_FLAGS };
  return {
    usage: command.usage,
    flags: Object.entries(flags).map(([name, flag]) => ({
      flag: `--${name}${flag.value ? ` ${flag.value}` : ""}${flag.multiple ? " (repeatable)" : ""}`,
      does: flag.does,
    })),
    example: command.example,
  };
}

function commandLine(command: Command): string {
  return command.name ? `leadline ${command.name}` : "leadline";
}

function helpHint(command: Command): string {
  return `Run \`${commandLine(command)} --help\` to see its flags`;
}

function list(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
