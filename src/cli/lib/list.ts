import { z } from "zod";
import { LeadlineError } from "../../core/errors.ts";
import { VERDICT_VALUES } from "../../core/verdict.ts";
import { readCompanies } from "../../data/companies.ts";
import { openDataRepo } from "../../data/data-repo.ts";
import { defineCommand } from "./command.ts";
import { companyColumns, companyRow } from "./company-views.ts";
import { total } from "./output.ts";

export const list = defineCommand({
  name: "list",
  hint: "Run `leadline list` to see every Company",
  usage:
    "leadline list [--verdict strong|maybe|no] [--unjudged] [--fields <field,...>]",
  example: "leadline list --verdict strong --fields website,teamSize",
  flags: {
    verdict: {
      type: "string",
      value: "strong|maybe|no",
      does: "Only the Companies with this Verdict",
    },
    unjudged: {
      type: "boolean",
      does: "Only the Companies not yet judged",
    },
    fields: {
      type: "string",
      value: "<field,...>",
      does: "Add columns: any Company field, such as website, or a fact name, such as teamSize",
    },
  },
  input: z.object({
    verdict: z.enum(VERDICT_VALUES).optional(),
    unjudged: z.boolean().default(false),
    fields: z
      .string()
      .optional()
      .transform((fields) =>
        (fields ?? "")
          .split(",")
          .map((field) => field.trim())
          .filter(Boolean),
      ),
  }),
  async handle(input, { env, dataDir }) {
    if (input.verdict && input.unjudged) {
      throw new LeadlineError(
        "--verdict and --unjudged contradict each other, since an unjudged Company has no Verdict; give one.",
        [
          `Run \`leadline list --verdict ${input.verdict}\` to see the ${input.verdict} Companies`,
          "Run `leadline list --unjudged` to see the Companies not yet judged",
        ],
      );
    }
    const repo = await openDataRepo(dataDir, env);
    const companies = await readCompanies(repo);
    const columns = companyColumns(companies, input.fields);
    const shown = companies.filter(({ verdict }) =>
      input.unjudged
        ? verdict === null
        : !input.verdict || verdict?.value === input.verdict,
    );
    const rows = shown.map((company) => companyRow(company, columns));
    if (companies.length === 0) {
      return {
        total: total(0, 0),
        companies: [],
        empty: "The Data repo has no Companies yet.",
        help: ["Run `leadline add <name> --website <url>` to add a Company"],
      };
    }
    if (rows.length === 0) {
      return {
        total: total(0, companies.length),
        companies: [],
        empty: input.unjudged
          ? "Every Company has a Verdict."
          : `No Company has a ${input.verdict} Verdict.`,
        help: ["Run `leadline list` to see every Company"],
      };
    }
    return {
      total: total(rows.length, companies.length),
      companies: rows,
      help: [
        "Run `leadline show <slug>` to see a Company's facts and sources",
        ...(input.unjudged
          ? [
              "Run `leadline judge <slug> --verdict strong|maybe|no --reason <criterion>=<text>` to judge one",
            ]
          : []),
        "Run `leadline list --fields <field,...>` to add columns, such as website or a fact name",
      ],
    };
  },
});
