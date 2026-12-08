import { z } from "zod";
import { CalendarDateSchema } from "../../core/dates.ts";
import { CHANNELS, logMove, MOVE_KINDS } from "../../core/move.ts";
import { readCompany, writeCompanies } from "../../data/companies.ts";
import { openDataRepo } from "../../data/data-repo.ts";
import { defineCommand } from "./command.ts";

export const log = defineCommand({
  name: "log",
  hint: "Run `leadline log <slug> <kind>` to record a Move on an Opportunity",
  usage: `leadline log <slug> <${MOVE_KINDS.join("|")}> [--person <id>] [--channel <channel>] [--text <text>] [--role <role>] [--url <url>] [--round <n>] [--interview-type <type>] [--date <YYYY-MM-DD>]`,
  example:
    'leadline log acme-robotics message --person jane-doe --channel email --text "Saw your post on fleet routing..."',
  positionals: ["slug", "kind"],
  flags: {
    person: {
      type: "string",
      value: "<id>",
      does: "The Person it was with, by the id `show` prints",
    },
    channel: {
      type: "string",
      value: `<${CHANNELS.join("|")}>`,
      does: "How it was sent or received",
    },
    text: {
      type: "string",
      value: "<text>",
      does: "What was said; keep a sent message's text so a follow-up can quote it",
    },
    role: {
      type: "string",
      value: "<role>",
      does: "The role applied for; applied needs one",
    },
    url: {
      type: "string",
      value: "<url>",
      does: "The posting applied through; applied only",
    },
    round: {
      type: "string",
      value: "<n>",
      does: "Which interview round, from 1; interview needs one",
    },
    "interview-type": {
      type: "string",
      value: "<type>",
      does: "The kind of interview, such as screen or technical; interview only",
    },
    date: {
      type: "string",
      value: "<YYYY-MM-DD>",
      does: "The day it happened (default: today)",
    },
  },
  input: z.object({
    slug: z.string().trim().min(1),
    kind: z.enum(MOVE_KINDS),
    person: z.string().trim().min(1).optional(),
    channel: z.enum(CHANNELS).optional(),
    text: z.string().trim().min(1).optional(),
    role: z.string().trim().min(1).optional(),
    url: z.url().optional(),
    round: z.coerce.number().int().positive().optional(),
    "interview-type": z.string().trim().min(1).optional(),
    date: CalendarDateSchema.optional(),
  }),
  async handle(input, { env, today, dataDir }) {
    const repo = await openDataRepo(dataDir, env);
    const { outcome, company, opportunity, move, suggest } = logMove(
      await readCompany(repo, input.slug),
      {
        kind: input.kind,
        date: input.date,
        person: input.person,
        channel: input.channel,
        text: input.text,
        role: input.role,
        url: input.url,
        round: input.round,
        interviewType: input["interview-type"],
      },
      today,
    );
    // Status is never derived from Moves (ADR-0002): the agent proposes the
    // likely next one and the user approves it.
    const help: string[] = [];
    if (suggest) {
      help.push(
        `Run \`leadline status ${company.slug} ${suggest}\` to move it on from ${opportunity.status}, once the user approves`,
      );
    }
    help.push(
      `Run \`leadline next ${company.slug} <action> --date <YYYY-MM-DD>\` to set the Next action`,
      `Run \`leadline show ${company.slug}\` to see its timeline`,
    );
    const document = {
      company: company.slug,
      opportunity: opportunity.id,
      status: opportunity.status,
      move,
    };
    if (outcome === "unchanged") {
      return {
        ...document,
        result: "already logged, so nothing changed",
        help,
      };
    }
    const commit = `log: ${company.slug} ${move.kind}`;
    await writeCompanies(repo, [company], commit);
    return { ...document, result: "logged", commit, help };
  },
});
