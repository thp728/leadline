import { z } from "zod";
import { CalendarDateSchema } from "../../core/dates.ts";
import { setStatus } from "../../core/opportunity.ts";
import { STATUSES } from "../../core/transitions.ts";
import { readCompany, writeCompanies } from "../../data/companies.ts";
import { openDataRepo } from "../../data/data-repo.ts";
import { defineCommand } from "./command.ts";

export const status = defineCommand({
  name: "status",
  hint: "Run `leadline status <slug> <status>` to move an Opportunity on",
  usage:
    "leadline status <slug> <status> [--until <YYYY-MM-DD>] [--reason <text>]",
  example: 'leadline status acme-robotics lost --reason "no reply"',
  positionals: ["slug", "status"],
  flags: {
    until: {
      type: "string",
      value: "<YYYY-MM-DD>",
      does: "The return date; parked needs one",
    },
    reason: {
      type: "string",
      value: "<text>",
      does: "Why it closed; declined, lost and withdrawn need one",
    },
  },
  input: z.object({
    slug: z.string().trim().min(1),
    status: z.enum(STATUSES),
    until: CalendarDateSchema.optional(),
    reason: z.string().trim().min(1).optional(),
  }),
  async handle(input, { env, today, dataDir }) {
    const repo = await openDataRepo(dataDir, env);
    const { outcome, company, opportunity, from } = setStatus(
      await readCompany(repo, input.slug),
      { status: input.status, until: input.until, reason: input.reason },
      today,
    );
    const help = [
      `Run \`leadline show ${company.slug}\` to see where it stands`,
    ];
    if (outcome === "unchanged") {
      return {
        company: company.slug,
        opportunity: opportunity.id,
        status: opportunity.status,
        result: `already ${opportunity.status}, so nothing changed`,
        help,
      };
    }
    const commit = `status: ${company.slug} ${opportunity.status}`;
    await writeCompanies(repo, [company], commit);
    return {
      company: company.slug,
      opportunity: opportunity.id,
      status: opportunity.status,
      result: `moved from ${from}`,
      commit,
      help,
    };
  },
});
