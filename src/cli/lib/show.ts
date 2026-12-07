import { z } from "zod";
import { readCompany } from "../../data/companies.ts";
import { openDataRepo } from "../../data/data-repo.ts";
import { defineCommand } from "./command.ts";
import { companyDetail } from "./company-views.ts";

export const show = defineCommand({
  name: "show",
  hint: "Run `leadline show <slug>` to see a Company's facts and sources",
  usage: "leadline show <slug> [--full]",
  example: "leadline show acme-robotics --full",
  positionals: ["slug"],
  flags: {
    full: {
      type: "boolean",
      does: "Print long text whole instead of cutting it",
    },
  },
  input: z.object({
    slug: z.string().trim().min(1),
    full: z.boolean().default(false),
  }),
  async handle(input, { env, dataDir }) {
    const repo = await openDataRepo(dataDir, env);
    const company = await readCompany(repo, input.slug);
    const { detail, cut } = companyDetail(company, input.full);
    const help = cut
      ? [`Run \`leadline show ${company.slug} --full\` to see the full text`]
      : [];
    if (!company.verdict) {
      help.push(
        `Run \`leadline judge ${company.slug} --verdict strong|maybe|no --reason <criterion>=<text>\` to judge it`,
      );
    }
    help.push("Run `leadline list` to see every Company");
    return { ...detail, help };
  },
});
