// `leadline import yc`: Companies from the YC directory, each through the same
// `add` every source uses (ADR-0004), in one commit per run so reverting it
// undoes the run. `yc` is a positional, so the two-word command needs nothing
// from the dispatcher; a second source would be one more value in its schema.
import { z } from "zod";
import { addCompany, type Company } from "../../core/company.ts";
import { readCompanies, writeCompanies } from "../../data/companies.ts";
import { openDataRepo } from "../../data/data-repo.ts";
import { readProfile } from "../../data/profile.ts";
import { readYcDirectory } from "../../sources/yc.ts";
import { defineCommand } from "./command.ts";

const DEFAULT_LIMIT = 40;

export const importCommand = defineCommand({
  name: "import",
  hint: "Run `leadline import yc` to import Companies from the YC directory that fit your Profile",
  usage: "leadline import yc [--limit <n>] [--all]",
  example: "leadline import yc --limit 20",
  positionals: ["source"],
  flags: {
    limit: {
      type: "string",
      value: "<n>",
      does: `Import at most this many Companies that pass the filters, newest batch first (default: ${DEFAULT_LIMIT})`,
    },
    all: {
      type: "boolean",
      does: "Skip the Profile's filters and read the full directory, not only hiring Companies",
    },
  },
  input: z.object({
    source: z.literal("yc", {
      error: "the one source is yc, as in `leadline import yc`",
    }),
    limit: z.coerce.number().int().positive().default(DEFAULT_LIMIT),
    all: z.boolean().default(false),
  }),
  async handle(input, { env, now, dataDir, fetch }) {
    const repo = await openDataRepo(dataDir, env);
    const filter = input.all ? "all" : await readProfile(repo);
    const directory = await readYcDirectory({
      filter,
      limit: input.limit,
      now,
      fetch,
    });

    let companies = await readCompanies(repo);
    const added: Company[] = [];
    const updated = new Map<string, Company>();
    let present = 0;
    for (const candidate of directory.candidates) {
      const { outcome, company } = addCompany(companies, candidate);
      if (outcome === "added") {
        added.push(company);
        companies = [...companies, company];
        continue;
      }
      present += 1;
      if (outcome === "unchanged") continue;
      updated.set(company.slug, company);
      companies = companies.map((other) =>
        other.slug === company.slug ? company : other,
      );
    }

    const counts = {
      read: directory.read,
      added: added.map(({ slug, name }) => ({ company: slug, name })),
      present,
      updated: [...updated.keys()],
      filteredOut: directory.filteredOut,
      overLimit: directory.overLimit,
    };
    const help = [
      added.length > 0
        ? `Run \`leadline show ${added[0]?.slug}\` to see a Company's facts and sources`
        : "Run `leadline show <slug>` to see a Company's facts and sources",
      "Run `leadline list` to see every Company",
      ...(directory.overLimit > 0
        ? [
            `Run \`leadline import yc${input.all ? " --all" : ""} --limit ${input.limit + directory.overLimit}\` to import past the limit`,
          ]
        : []),
    ];
    if (added.length === 0 && updated.size === 0) {
      return {
        ...counts,
        result:
          "nothing changed: every Company that passed is already in the Data repo",
        help,
      };
    }
    const commit = `import yc: ${added.length} added${updated.size > 0 ? `, ${updated.size} updated` : ""}`;
    await writeCompanies(repo, [...added, ...updated.values()], commit);
    return { ...counts, commit, help };
  },
});
