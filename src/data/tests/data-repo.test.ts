// The Data repo lookup (ADR-0003): --data-dir, then LEADLINE_DATA_DIR, then
// data_dir in the machine config, then ~/.leadline. The first one set wins, and
// a missing or invalid one is an error naming it, never a fallback.
import { cp, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  exampleDataRepo,
  testEnv,
} from "../../../examples/example-data-repo.ts";
import { openDataRepo } from "../data-repo.ts";

async function writeMachineConfig(
  configHome: string,
  toml: string,
): Promise<void> {
  await mkdir(join(configHome, "leadline"), { recursive: true });
  await writeFile(join(configHome, "leadline", "config.toml"), toml);
}

async function missingFolder(): Promise<string> {
  return join(await mkdtemp(join(tmpdir(), "leadline-missing-")), "nowhere");
}

describe("each lookup step finds the Data repo", () => {
  test("--data-dir comes first", async () => {
    const flagged = await exampleDataRepo();
    const env = await testEnv({ LEADLINE_DATA_DIR: await exampleDataRepo() });

    expect((await openDataRepo(flagged, env)).dir).toBe(flagged);
  });

  test("then LEADLINE_DATA_DIR", async () => {
    const fromEnv = await exampleDataRepo();
    const env = await testEnv({ LEADLINE_DATA_DIR: fromEnv });
    await writeMachineConfig(
      join(env.HOME as string, ".config"),
      `data_dir = "${await exampleDataRepo()}"\n`,
    );

    expect((await openDataRepo(undefined, env)).dir).toBe(fromEnv);
  });

  test("then data_dir in $XDG_CONFIG_HOME/leadline/config.toml", async () => {
    const configured = await exampleDataRepo();
    const configHome = await mkdtemp(join(tmpdir(), "leadline-xdg-"));
    await writeMachineConfig(configHome, `data_dir = "${configured}"\n`);
    const env = await testEnv({ XDG_CONFIG_HOME: configHome });

    expect((await openDataRepo(undefined, env)).dir).toBe(configured);
  });

  test("with ~/.config/leadline/config.toml when XDG_CONFIG_HOME is unset", async () => {
    const env = await testEnv();
    const home = env.HOME as string;
    const configured = await exampleDataRepo();
    await writeMachineConfig(
      join(home, ".config"),
      `data_dir = "${configured}"\n`,
    );

    expect((await openDataRepo(undefined, env)).dir).toBe(configured);
  });

  test("a ~ in data_dir means the home folder", async () => {
    const env = await testEnv();
    const home = env.HOME as string;
    await cp(await exampleDataRepo(), join(home, "search"), {
      recursive: true,
    });
    await writeMachineConfig(join(home, ".config"), 'data_dir = "~/search"\n');

    expect((await openDataRepo(undefined, env)).dir).toBe(join(home, "search"));
  });

  test("then ~/.leadline", async () => {
    const env = await testEnv();
    const home = env.HOME as string;
    await cp(await exampleDataRepo(), join(home, ".leadline"), {
      recursive: true,
    });

    expect((await openDataRepo(undefined, env)).dir).toBe(
      join(home, ".leadline"),
    );
  });
});

describe("a missing or invalid setting is an error naming it, with no fallback", () => {
  test("--data-dir at a missing folder fails even when LEADLINE_DATA_DIR is valid", async () => {
    const missing = await missingFolder();
    const env = await testEnv({ LEADLINE_DATA_DIR: await exampleDataRepo() });

    await expect(openDataRepo(missing, env)).rejects.toThrow(
      `--data-dir points to ${missing}, which doesn't exist.`,
    );
  });

  test("LEADLINE_DATA_DIR at a missing folder fails even when the machine config is valid", async () => {
    const missing = await missingFolder();
    const env = await testEnv({ LEADLINE_DATA_DIR: missing });
    await writeMachineConfig(
      join(env.HOME as string, ".config"),
      `data_dir = "${await exampleDataRepo()}"\n`,
    );

    await expect(openDataRepo(undefined, env)).rejects.toThrow(
      `LEADLINE_DATA_DIR points to ${missing}, which doesn't exist.`,
    );
  });

  test("data_dir at a missing folder fails even when ~/.leadline is valid", async () => {
    const missing = await missingFolder();
    const env = await testEnv();
    const home = env.HOME as string;
    await cp(await exampleDataRepo(), join(home, ".leadline"), {
      recursive: true,
    });
    await writeMachineConfig(
      join(home, ".config"),
      `data_dir = "${missing}"\n`,
    );

    await expect(openDataRepo(undefined, env)).rejects.toThrow(
      `data_dir in ${join(home, ".config", "leadline", "config.toml")} points to ${missing}, which doesn't exist.`,
    );
  });

  test("no Data repo at the default location says so", async () => {
    const env = await testEnv();

    await expect(openDataRepo(undefined, env)).rejects.toThrow(
      `No Data repo at ${join(env.HOME as string, ".leadline")}, the default location.`,
    );
  });

  test("a folder that isn't a Data repo is refused", async () => {
    const dir = await mkdtemp(join(tmpdir(), "leadline-plain-"));
    await writeFile(join(dir, "notes.txt"), "just notes\n");

    await expect(openDataRepo(dir, await testEnv())).rejects.toThrow(
      `--data-dir points to ${dir}, which isn't a Data repo`,
    );
  });

  test("a machine config that isn't valid TOML is refused, naming it", async () => {
    const env = await testEnv();
    const configDir = join(env.HOME as string, ".config");
    await writeMachineConfig(configDir, "data_dir = \n");

    await expect(openDataRepo(undefined, env)).rejects.toThrow(
      `${join(configDir, "leadline", "config.toml")} isn't valid TOML`,
    );
  });
});
