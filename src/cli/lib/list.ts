import { z } from "zod";
import type { Company } from "../../core/company.ts";
import { LeadlineError } from "../../core/errors.ts";
import { STATUSES, type Status } from "../../core/transitions.ts";
import { VERDICT_VALUES } from "../../core/verdict.ts";
import { readCompanies } from "../../data/companies.ts";
import { openDataRepo } from "../../data/data-repo.ts";
import { readProfile } from "../../data/profile.ts";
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
  usage:
    "leadline list [--verdict strong|maybe|no] [--unjudged] [--status <status>] [--fields <field,...>]",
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
    status: {
      type: "string",
      value: "<status>",
      does: "List the Opportunities at this Status instead of Companies",
    },
  },
  input: z.object({
    verdict: z.enum(VERDICT_VALUES).optional(),
    unjudged: z.boolean().default(false),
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
    if (input.status) return opportunityList(companies, input.status, input);
    const columns = companyColumns(companies, input.fields);
    const shown = companies.filter(({ verdict }) =>
      input.unjudged
        ? verdict === null
        : !input.verdict || verdict?.value === input.verdict,
    );
    // The Profile marks matching roles, so it is read only for the roles column.
    const profileRoles = columns.includes("roles")
      ? (await readProfile(repo)).roles
      : [];
    const rows = shown.map((company) =>
      companyRow(company, columns, profileRoles),
    );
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

/** `list --status`: the Opportunities at `status`, with "N of M" over every Opportunity. */
function opportunityList(
  companies: readonly Company[],
  status: Status,
  companyFilters: {
    readonly fields: readonly string[];
    readonly verdict?: string | undefined;
    readonly unjudged: boolean;
  },
): Document {
  if (companyFilters.fields.length > 0) {
    throw new LeadlineError(
      "--fields adds Company columns, so it can't be given with --status.",
      ["Run `leadline list --status <status>` without --fields"],
    );
  }
  if (companyFilters.verdict || companyFilters.unjudged) {
    throw new LeadlineError(
      "--verdict and --unjudged filter Companies, so they can't be given with --status.",
      ["Run `leadline list --status <status>` without --verdict or --unjudged"],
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
