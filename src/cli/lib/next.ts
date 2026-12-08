import { z } from "zod";
import { CalendarDateSchema } from "../../core/dates.ts";
import { LeadlineError } from "../../core/errors.ts";
import { setNextAction } from "../../core/opportunity.ts";
import { readCompany, writeCompanies } from "../../data/companies.ts";
import { openDataRepo } from "../../data/data-repo.ts";
import { defineCommand } from "./command.ts";

export const next = defineCommand({
  name: "next",
  hint: "Run `leadline next <slug> <action> --date <YYYY-MM-DD>` to set an Opportunity's Next action",
  usage: "leadline next <slug> <action> --date <YYYY-MM-DD> | --clear",
  example:
    'leadline next acme-robotics "follow up with the founder" --date 2026-12-14',
  positionals: ["slug", "action"],
  flags: {
    date: {
      type: "string",
      value: "<YYYY-MM-DD>",
      does: "The day it is due; an action needs one",
    },
    clear: {
      type: "boolean",
      does: "Clear the Next action instead of setting one",
    },
  },
  input: z.object({
    slug: z.string().trim().min(1),
    action: z.string().trim().min(1).optional(),
    date: CalendarDateSchema.optional(),
    clear: z.boolean().default(false),
  }),
  async handle(input, { env, dataDir }) {
    const nextAction = checkLine(input);
    const repo = await openDataRepo(dataDir, env);
    const { outcome, company } = setNextAction(
      await readCompany(repo, input.slug),
      nextAction,
    );
    const document = {
      company: company.slug,
      nextAction: nextAction ?? "none",
    };
    const help = [
      `Run \`leadline show ${company.slug}\` to see where it stands`,
    ];
    if (outcome === "unchanged") {
      return {
        ...document,
        result: `already ${nextAction ? "set" : "clear"}, so nothing changed`,
        help,
      };
    }
    const commit = `next: ${company.slug}`;
    await writeCompanies(repo, [company], commit);
    return { ...document, result: outcome, commit, help };
  },
});

/** An action with its --date, or --clear alone; returns the Next action, or null to clear. */
function checkLine(input: {
  slug: string;
  action?: string | undefined;
  date?: string | undefined;
  clear: boolean;
}): { action: string; date: string } | null {
  const { slug, action, date, clear } = input;
  const set = `Run \`leadline next ${slug} <action> --date <YYYY-MM-DD>\` to set it`;
  const unset = `Run \`leadline next ${slug} --clear\` to clear it`;
  if (clear) {
    if (action === undefined && date === undefined) return null;
    throw new LeadlineError(
      "--clear takes no action or --date; give one or the other.",
      [unset, set],
    );
  }
  if (action === undefined) {
    throw new LeadlineError(
      "Give the Next action and its --date, or --clear to clear it.",
      [set, unset],
    );
  }
  if (date === undefined) {
    throw new LeadlineError(
      "A Next action needs the day it is due: give --date <YYYY-MM-DD>.",
      [set],
    );
  }
  return { action, date };
}
