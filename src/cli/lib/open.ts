import { z } from "zod";
import { openOpportunity } from "../../core/opportunity.ts";
import { readCompany, writeCompanies } from "../../data/companies.ts";
import { openDataRepo } from "../../data/data-repo.ts";
import { defineCommand } from "./command.ts";

export const open = defineCommand({
  name: "open",
  hint: "Run `leadline open <slug>` to pursue a Company",
  usage: "leadline open <slug>",
  example: "leadline open acme-robotics",
  positionals: ["slug"],
  flags: {},
  input: z.object({ slug: z.string().trim().min(1) }),
  async handle(input, { env, today, dataDir }) {
    const repo = await openDataRepo(dataDir, env);
    const { company, opportunity } = openOpportunity(
      await readCompany(repo, input.slug),
      today,
    );
    const commit = `open: ${company.slug}`;
    await writeCompanies(repo, [company], commit);
    return {
      company: company.slug,
      opportunity: opportunity.id,
      status: opportunity.status,
      result: "opened",
      commit,
      help: [
        `Run \`leadline person add ${company.slug} --name <name>\` to add someone to write to`,
        `Run \`leadline status ${company.slug} reached\` once you've sent a message or applied`,
        `Run \`leadline show ${company.slug}\` to see where it stands`,
      ],
    };
  },
});
