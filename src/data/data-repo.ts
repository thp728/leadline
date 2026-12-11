// Finding and creating the Data repo (ADR-0003). The lookup checks `--data-dir`,
// then LEADLINE_DATA_DIR, then `data_dir` in the machine config, then
// `~/.leadline`. The first one set wins: if it is missing or isn't a Data repo,
// that is an error naming the setting, never a fallback to the next.
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { LeadlineError } from "../core/errors.ts";
import { PROFILE_TEMPLATE } from "../core/profile.ts";
import { commitFiles, initRepo } from "./lib/git.ts";
import {
  machineConfigPath,
  readConfiguredDataDir,
} from "./lib/machine-config.ts";
import { readProfile } from "./profile.ts";

export interface DataRepoLocation {
  /** Absolute path of the folder. */
  readonly dir: string;
  /** Which lookup step chose it. */
  readonly via: "--data-dir" | "LEADLINE_DATA_DIR" | "data_dir" | "default";
  /** The setting as an error names it, such as `data_dir in <config path>`. */
  readonly setting: string;
}

/** The message of a new Data repo's first commit. */
export const INIT_COMMIT = "init: data repo";

/** An opened Data repo, and the environment its Git commands run in. */
export interface DataRepo {
  readonly dir: string;
  readonly env: NodeJS.ProcessEnv;
}

/** Resolves where the Data repo should be, without checking that it exists. */
export async function locateDataRepo(
  dataDirFlag: string | undefined,
  env: NodeJS.ProcessEnv,
): Promise<DataRepoLocation> {
  const home = env.HOME || homedir();
  const at = (path: string) => resolve(expandHome(path, home));
  if (dataDirFlag) {
    return { dir: at(dataDirFlag), via: "--data-dir", setting: "--data-dir" };
  }
  if (env.LEADLINE_DATA_DIR) {
    return {
      dir: at(env.LEADLINE_DATA_DIR),
      via: "LEADLINE_DATA_DIR",
      setting: "LEADLINE_DATA_DIR",
    };
  }
  const configPath = machineConfigPath(env, home);
  const configured = await readConfiguredDataDir(configPath);
  if (configured) {
    return {
      dir: at(configured),
      via: "data_dir",
      setting: `data_dir in ${configPath}`,
    };
  }
  return {
    dir: join(home, ".leadline"),
    via: "default",
    setting: "the default location",
  };
}

/** Finds the Data repo and checks that it is one, or throws naming the setting. */
export async function openDataRepo(
  dataDirFlag: string | undefined,
  env: NodeJS.ProcessEnv,
): Promise<DataRepo> {
  const location = await locateDataRepo(dataDirFlag, env);
  const { dir, setting } = location;
  const found = await inspect(dir);
  if (found === "data-repo") return { dir, env };

  const initHint = `Run \`leadline init${location.via === "--data-dir" ? ` --data-dir ${dir}` : ""}\` to create a Data repo there`;
  if (found === "missing") {
    throw new LeadlineError(
      location.via === "default"
        ? `No Data repo at ${dir}, the default location.`
        : `${setting} points to ${dir}, which doesn't exist.`,
      [initHint, "Pass `--data-dir <path>` to use a Data repo elsewhere"],
    );
  }
  throw new LeadlineError(
    `${setting} points to ${dir}, which isn't a Data repo: it needs profile.toml and a .git folder.`,
    [
      `Point ${location.via === "default" ? "`--data-dir`" : setting} at your Data repo`,
      "Run `leadline init --data-dir <new-folder>` to create one",
    ],
  );
}

/**
 * Creates a Data repo at `location`: a starting Profile, `companies/`, and a
 * first commit. On a Data repo with a valid Profile it changes nothing and
 * returns `created: false`. It refuses any other non-empty folder.
 */
export async function initDataRepo(
  location: DataRepoLocation,
  env: NodeJS.ProcessEnv,
): Promise<{ created: boolean }> {
  const { dir } = location;
  const found = await inspect(dir);
  if (found === "data-repo") {
    await readProfile({ dir });
    return { created: false };
  }
  if (found === "other") {
    throw new LeadlineError(
      `${dir} isn't empty and isn't a Data repo, so init won't write there.`,
      [
        "Run `leadline init --data-dir <new-folder>` to create a Data repo in a new folder",
      ],
    );
  }

  await mkdir(dir, { recursive: true });
  const written = [".git", "profile.toml", "companies"];
  try {
    await initRepo(dir, env);
    await writeFile(join(dir, "profile.toml"), PROFILE_TEMPLATE);
    await mkdir(join(dir, "companies"));
    // Git keeps no empty folders, so a clone would lose companies/ without it.
    await writeFile(join(dir, "companies", ".gitkeep"), "");
    await commitFiles(
      dir,
      ["profile.toml", "companies/.gitkeep"],
      INIT_COMMIT,
      env,
    );
  } catch (error) {
    // Leave the folder as it was, so running init again starts clean.
    await Promise.all(
      written.map((name) =>
        rm(join(dir, name), { recursive: true, force: true }),
      ),
    );
    throw error;
  }
  return { created: true };
}

type Found = "missing" | "empty" | "data-repo" | "other";

async function inspect(dir: string): Promise<Found> {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return "missing";
    if (code === "ENOTDIR") return "other";
    throw error;
  }
  if (entries.length === 0) return "empty";
  if (entries.includes(".git") && (await isFile(join(dir, "profile.toml")))) {
    return "data-repo";
  }
  return "other";
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

function expandHome(path: string, home: string): string {
  if (path === "~") return home;
  if (path.startsWith("~/")) return join(home, path.slice(2));
  return path;
}
