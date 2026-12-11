import { z } from "zod";
import { addLink } from "../../core/opportunity.ts";
import { readCompany, writeCompanies } from "../../data/companies.ts";
import { openDataRepo } from "../../data/data-repo.ts";
import { defineCommand } from "./command.ts";

export const link = defineCommand({
  name: "link",
  hint: "Run `leadline link <slug> --label <label> --url <url-or-path>` to point an Opportunity at something kept elsewhere",
  usage: "leadline link <slug> --label <label> --url <url-or-path>",
  example:
    'leadline link acme-robotics --label "prep notes" --url ~/notes/acme-prep.md',
  positionals: ["slug"],
  flags: {
    label: {
      type: "string",
      value: "<label>",
      does: "What it is, such as prep notes or resume sent",
    },
    url: {
      type: "string",
      value: "<url-or-path>",
      does: "A URL or a file path",
    },
  },
  input: z.object({
    slug: z.string().trim().min(1),
    label: z.string().trim().min(1),
    url: z.string().trim().min(1),
  }),
  async handle(input, { env, dataDir }) {
    const repo = await openDataRepo(dataDir, env);
    const link = { label: input.label, url: input.url };
    const { outcome, company } = addLink(
      await readCompany(repo, input.slug),
      link,
    );
    const help = [`Run \`leadline show ${company.slug}\` to see its Links`];
    if (outcome === "unchanged") {
      return {
        company: company.slug,
        link,
        result: "already added, so nothing changed",
        help,
      };
    }
    const commit = `link: ${company.slug} ${link.label}`;
    await writeCompanies(repo, [company], commit);
    return { company: company.slug, link, result: "added", commit, help };
  },
});
