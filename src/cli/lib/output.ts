// The CLI's output contract (ADR-0004, ADR-0007): TOON by default, the same
// content as JSON with --json, help[] last, and one error document for exit 1
// and exit 2 alike.
import { encode } from "@toon-format/toon";

/** A command's result. `help` gives concrete next commands and always prints last. */
export interface Document {
  readonly [field: string]: unknown;
  readonly help: readonly string[];
}

export function render(
  document: Readonly<Record<string, unknown>>,
  json: boolean,
): string {
  const { help, ...fields } = document;
  const ordered = help === undefined ? fields : { ...fields, help };
  return json
    ? `${JSON.stringify(ordered, null, 2)}\n`
    : `${encode(ordered)}\n`;
}

/** The error document: one sentence, then help[] lines giving the next command to try. */
export function errorDocument(
  message: string,
  help: readonly string[],
): Document {
  return { error: message, help };
}

/** Shortens a path under the home folder to `~/...`. */
export function displayPath(path: string, home: string | undefined): string {
  if (!home) return path;
  if (path === home) return "~";
  return path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path;
}
