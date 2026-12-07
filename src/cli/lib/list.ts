import { z } from "zod";
import { readCompanies } from "../../data/companies.ts";
import { openDataRepo } from "../../data/data-repo.ts";
import { defineCommand } from "./command.ts";
import { companyColumns, companyRow } from "./company-views.ts";
import { total } from "./output.ts";

export const list = defineCommand({
  name: "list",
  hint: "Run `leadline list` to see every Company",
  usage: "leadline list [--fields <field,...>]",
  example: "leadline list --fields website,teamSize",
  flags: {
    fields: {
      type: "string",
      value: "<field,...>",
      does: "Add columns: any Company field, such as website, or a fact name, such as teamSize",
    },
  },
  input: z.object({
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
