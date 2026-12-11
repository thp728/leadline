import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse, TomlError } from "smol-toml";
import { LeadlineError } from "../core/errors.ts";
import { type Profile, parseProfile } from "../core/profile.ts";

/** Reads and validates the Data repo's `profile.toml`, or throws naming the file and field. */
export async function readProfile(repo: {
  readonly dir: string;
}): Promise<Profile> {
  const file = join(repo.dir, "profile.toml");
  const source = await readFile(file, "utf8");
  let raw: unknown;
  try {
    raw = parse(source);
  } catch (error) {
    if (!(error instanceof TomlError)) throw error;
    throw new LeadlineError(
      `${file} isn't valid TOML at line ${error.line}: ${error.message.split("\n")[0]}`,
      [`Fix line ${error.line} of ${file}, then run the command again`],
    );
  }
  return parseProfile(raw, file);
}
