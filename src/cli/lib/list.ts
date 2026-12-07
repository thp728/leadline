import { z } from "zod";
import type { Company } from "../../core/company.ts";
import { LeadlineError } from "../../core/errors.ts";
import { STATUSES, type Status } from "../../core/transitions.ts";
import { readCompanies } from "../../data/companies.ts";
import { openDataRepo } from "../../data/data-repo.ts";
import { defineCommand } from "./command.ts";
import {
  companyColumns,
  companyRow,
  opportunityRows,
} from "./company-views.ts";
import { type Document, total } from "./output.ts";

export const list = defineCommand({
  name: "list",
  hint: "Run `leadline list` to see every Company",
  usage: "leadline list [--status <status>] [--fields <field,...>]",
  example: "leadline list --fields website,teamSize",
  flags: {
    fields: {
      type: "string",
      value: "<field,...>",
      does: "Add columns: any Company field, such as website, or a fact name, such as teamSize",
    },
    status: {
      type: "string",
      value: "<status>",
      does: "List the Opportunities at this Status instead of Companies",
    },
  },
  input: z.object({
    status: z.enum(STATUSES).optional(),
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
    const repo = await openDataRepo(dataDir, env);
    const companies = await readCompanies(repo);
    if (input.status)
      return opportunityList(companies, input.status, input.fields);
    const columns = companyColumns(companies, input.fields);
    const rows = companies.map((company) => companyRow(company, columns));
    if (rows.length === 0) {
      return {
        total: total(0, 0),
        companies: [],
        empty: "The Data repo has no Companies yet.",
        help: ["Run `leadline add <name> --website <url>` to add a Company"],
      };
    }
    return {
      total: total(rows.length, companies.length),
      companies: rows,
      help: [
        "Run `leadline show <slug>` to see a Company's facts and sources",
        "Run `leadline list --fields <field,...>` to add columns, such as website or a fact name",
      ],
    };
  },
});

/** `list --status`: the Opportunities at `status`, with "N of M" over every Opportunity. */
function opportunityList(
  companies: readonly Company[],
  status: Status,
  fields: readonly string[],
): Document {
  if (fields.length > 0) {
    throw new LeadlineError(
      "--fields adds Company columns, so it can't be given with --status.",
      ["Run `leadline list --status <status>` without --fields"],
    );
  }
  const { rows, of } = opportunityRows(companies, status);
  const help = [
    "Run `leadline show <slug>` to see a Company and its Opportunity",
    "Run `leadline status <slug> <status>` to move an Opportunity on",
  ];
  if (rows.length === 0) {
    return {
      total: total(0, of),
      opportunities: [],
      empty: `No Opportunity is ${status}.`,
      help,
    };
  }
  return { total: total(rows.length, of), opportunities: rows, help };
}
