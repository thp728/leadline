import { join } from "node:path";
import { z } from "zod";
import {
  INIT_COMMIT,
  initDataRepo,
  locateDataRepo,
} from "../../data/data-repo.ts";
import { defineCommand } from "./command.ts";
import { displayPath } from "./output.ts";

export const init = defineCommand({
  name: "init",
  hint: "Run `leadline init` to create a Data repo with a starting Profile",
  usage: "leadline init [--data-dir <path>]",
  example: "leadline init --data-dir ~/job-search",
  flags: {},
  input: z.object({}),
  async handle(_input, { env, dataDir }) {
    const location = await locateDataRepo(dataDir, env);
    const { created } = await initDataRepo(location, env);
    const shown = displayPath(location.dir, env.HOME);
    const help = [
      `Edit ${join(shown, "profile.toml")} to describe your search: roles, size, locations and Criteria`,
    ];
    if (location.via === "--data-dir") {
      help.push(
        `Pass \`--data-dir ${shown}\` to every command, or set LEADLINE_DATA_DIR to it`,
      );
    }
    if (!created) {
      return {
        dataRepo: shown,
        result: "already a Data repo with a valid Profile, so nothing changed",
        help,
      };
    }
    return {
      dataRepo: shown,
      result: "created profile.toml and companies/",
      commit: INIT_COMMIT,
      help,
    };
  },
});
