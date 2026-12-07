// Machine config (ADR-0007): `$XDG_CONFIG_HOME/leadline/config.toml`, falling back
// to `~/.config/leadline/config.toml`. It holds `data_dir`, the third place the
// Data repo lookup checks.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "smol-toml";
import { LeadlineError } from "../../core/errors.ts";

export function machineConfigPath(
  env: NodeJS.ProcessEnv,
  home: string,
): string {
  const base = env.XDG_CONFIG_HOME || join(home, ".config");
  return join(base, "leadline", "config.toml");
}

/** Returns `data_dir` from the machine config, or undefined when it has none. */
export async function readConfiguredDataDir(
  path: string,
): Promise<string | undefined> {
  let source: string;
  try {
    source = await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
  let config: Record<string, unknown>;
  try {
    config = parse(source);
  } catch (error) {
    throw new LeadlineError(
      `${path} isn't valid TOML: ${(error as Error).message.split("\n")[0]}`,
      [`Fix ${path}, then run the command again`],
    );
  }
  const dataDir = config.data_dir;
  if (dataDir === undefined) return undefined;
  if (typeof dataDir !== "string" || dataDir === "") {
    throw new LeadlineError(
      `${path} has a bad data_dir: it must be a folder path in quotes.`,
      [`Fix data_dir in ${path}, then run the command again`],
    );
  }
  return dataDir;
}
