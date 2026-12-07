import { z } from "zod";
import { openDataRepo } from "../../data/data-repo.ts";
import { syncDataRepo } from "../../data/sync.ts";
import { defineCommand } from "./command.ts";
import { displayPath } from "./output.ts";

export const sync = defineCommand({
  name: "sync",
  hint: "Run `leadline sync` to share the Data repo with your other machines through its Git remote",
  usage: "leadline sync [--data-dir <path>]",
  example: "leadline sync",
  flags: {},
  input: z.object({}),
  async handle(_input, { env, dataDir }) {
    const repo = await openDataRepo(dataDir, env);
    const { remote, pulled, pushed } = await syncDataRepo(repo);
    const dataRepo = displayPath(repo.dir, env.HOME);
    const help = ["Run `leadline` to see what's due"];
    if (pulled.length === 0 && pushed.length === 0) {
      return { dataRepo, remote, result: "already in sync", help };
    }
    return { dataRepo, remote, pulled, pushed, help };
  },
});
