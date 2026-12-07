import { z } from "zod";
import { addCompany } from "../../core/company.ts";
import { readCompanies, writeCompanies } from "../../data/companies.ts";
import { openDataRepo } from "../../data/data-repo.ts";
import { defineCommand } from "./command.ts";

export const add = defineCommand({
  name: "add",
  hint: "Run `leadline add <name> --website <url>` to add a Company",
  usage:
    "leadline add <name> --website <url> [--source <label>] [--source-url <url>]",
  example:
    'leadline add "Acme Robotics" --website acme.example --source manual',
  positionals: ["name"],
  flags: {
    website: {
      type: "string",
      value: "<url>",
      does: "The Company's website; its domain is what add dedupes on",
    },
    source: {
      type: "string",
      value: "<label>",
      does: "Where the Company came from, such as yc (default: manual)",
    },
    "source-url": {
      type: "string",
      value: "<url>",
      does: "The page the Company came from",
    },
  },
  input: z.object({
    name: z.string().trim().min(1),
    website: z.string().trim().min(1),
    source: z.string().trim().min(1).default("manual"),
    "source-url": z.url().optional(),
  }),
  async handle(input, { env, dataDir }) {
    const repo = await openDataRepo(dataDir, env);
    const source = {
      source: input.source,
      url: input["source-url"] ?? null,
      fetchedAt: new Date().toISOString(),
    };
    const { outcome, company } = addCompany(await readCompanies(repo), {
      name: input.name,
      website: input.website,
      source,
    });
    const help = [
      `Run \`leadline show ${company.slug}\` to see its facts and sources`,
      "Run `leadline list` to see every Company",
    ];
    if (outcome === "unchanged") {
      return {
        company: company.slug,
        result: `already added from ${source.source}, so nothing changed`,
        help,
      };
    }
    const commit =
      outcome === "added"
        ? `add: ${company.slug}`
        : `add: ${company.slug} from ${source.source}`;
    await writeCompanies(repo, [company], commit);
    return {
      company: company.slug,
      result:
        outcome === "added"
          ? "added"
          : `already added; recorded ${source.source} as another source`,
      commit,
      help,
    };
  },
});
