import { z } from "zod";
import { judge as judgeCompany, VERDICT_VALUES } from "../../core/verdict.ts";
import { readCompany, writeCompanies } from "../../data/companies.ts";
import { openDataRepo } from "../../data/data-repo.ts";
import { readProfile } from "../../data/profile.ts";
import { defineCommand } from "./command.ts";

export const judge = defineCommand({
  name: "judge",
  hint: "Run `leadline judge <slug> --verdict strong|maybe|no --reason <criterion>=<text>` to judge a Company",
  usage:
    "leadline judge <slug> --verdict strong|maybe|no --reason <criterion>=<text>...",
  example:
    "leadline judge acme-robotics --verdict maybe --reason ownership=unknown --reason stage=Seed --reason team=unknown",
  positionals: ["slug"],
  flags: {
    verdict: {
      type: "string",
      value: "strong|maybe|no",
      does: "The Verdict on the Company's fit",
    },
    reason: {
      type: "string",
      multiple: true,
      value: "<criterion>=<text>",
      does: "One per Profile Criterion; `unknown` is a reason",
    },
  },
  input: z.object({
    slug: z.string().trim().min(1),
    verdict: z.enum(VERDICT_VALUES),
    reason: z.array(z.string()).default([]),
  }),
  async handle(input, { env, today, dataDir }) {
    const repo = await openDataRepo(dataDir, env);
    const profile = await readProfile(repo);
    const before = await readCompany(repo, input.slug);
    const { outcome, company } = judgeCompany(before, profile.criteria, {
      value: input.verdict,
      reasons: input.reason,
      today,
    });
    const help = [
      `Run \`leadline show ${company.slug}\` to see its Verdict and reasons`,
      `Run \`leadline list --verdict ${input.verdict}\` to see every ${input.verdict} Company`,
    ];
    if (outcome === "unchanged") {
      return {
        company: company.slug,
        verdict: input.verdict,
        result: `already judged ${input.verdict} with these reasons, so nothing changed`,
        help,
      };
    }
    const commit = `judge: ${company.slug} ${input.verdict}`;
    await writeCompanies(repo, [company], commit);
    return {
      company: company.slug,
      verdict: input.verdict,
      result: before.verdict
        ? `judged, replacing the ${before.verdict.value} Verdict of ${before.verdict.judgedOn}`
        : "judged",
      commit,
      help,
    };
  },
});
