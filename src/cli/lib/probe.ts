import { z } from "zod";
import type { Company } from "../../core/company.ts";
import { recordProbe } from "../../core/roles.ts";
import {
  readCompanies,
  readCompany,
  writeCompanies,
} from "../../data/companies.ts";
import { openDataRepo } from "../../data/data-repo.ts";
import { readProfile } from "../../data/profile.ts";
import { probeWebsite } from "../../sources/probe.ts";
import { defineCommand } from "./command.ts";
import { rolesSummary } from "./company-views.ts";

/** How many websites `--unjudged` probes at once. */
const AT_ONCE = 4;

export const probe = defineCommand({
  name: "probe",
  hint: "Run `leadline probe <slug>` to find a Company's job board and open roles",
  usage: "leadline probe (<slug> | --unjudged)",
  example: "leadline probe northwind-ai",
  positionals: ["slug"],
  flags: {
    unjudged: {
      type: "boolean",
      does: "Probe every Company that has no Verdict yet, in one commit",
    },
  },
  input: z
    .object({
      slug: z.string().trim().min(1).optional(),
      unjudged: z.boolean().default(false),
    })
    .refine(({ slug, unjudged }) => (slug === undefined) === unjudged, {
      message: "give one Company's <slug> or --unjudged, not both or neither",
      path: ["slug"],
    }),
  async handle(input, { env, dataDir, fetch }) {
    const repo = await openDataRepo(dataDir, env);
    const { roles: profileRoles } = await readProfile(repo);
    const companies = input.slug
      ? [await readCompany(repo, input.slug)]
      : await readCompanies(repo);
    // Unjudged: no Verdict recorded yet.
    const targets = input.slug
      ? companies
      : companies.filter(({ verdict }) => verdict === null);
    if (targets.length === 0) {
      return companies.length === 0
        ? {
            probed: [],
            empty: "The Data repo has no Companies yet.",
            help: [
              "Run `leadline add <name> --website <url>` to add a Company",
            ],
          }
        : {
            probed: [],
            empty: "Every Company has a Verdict, so none is unjudged.",
            help: [
              "Run `leadline probe <slug>` to probe one Company",
              "Run `leadline list` to see every Company",
            ],
          };
    }

    const results = await inBatches(targets, AT_ONCE, async (company) =>
      recordProbe(
        company,
        await probeWebsite(company.website, { fetch }),
        new Date().toISOString(),
      ),
    );
    const commit = input.slug
      ? `probe: ${input.slug}`
      : `probe: ${targets.length} ${targets.length === 1 ? "company" : "companies"}`;
    await writeCompanies(
      repo,
      results.map(({ company }) => company),
      commit,
    );

    const slug = input.slug ?? "<slug>";
    return {
      probed: results.map(({ company, rolesChanged }) =>
        probedRow(company, rolesChanged, profileRoles),
      ),
      commit,
      help: [
        `Run \`leadline show ${slug}\` to see its roles, with those matching your Profile marked`,
        "Run `leadline list --fields roles` to compare open roles across Companies",
      ],
    };
  },
});

/** One probed Company: what the probe found, and the roles the Company now has. */
function probedRow(
  company: Company,
  rolesChanged: boolean,
  profileRoles: readonly string[],
): Record<string, unknown> {
  const { outcome, detail } = company.probes.at(-1) ?? {};
  const summary = rolesSummary(company.roles, profileRoles);
  let roles = summary ?? "none found";
  if (summary && !rolesChanged) {
    roles +=
      outcome === "found"
        ? " (unchanged)"
        : ` (kept from ${company.roles?.fetchedAt.slice(0, 10)})`;
  }
  return { slug: company.slug, outcome, roles, detail };
}

/** Maps `items` through `task`, running at most `size` at a time, in order. */
async function inBatches<Item, Result>(
  items: readonly Item[],
  size: number,
  task: (item: Item) => Promise<Result>,
): Promise<Result[]> {
  const results: Result[] = [];
  for (let start = 0; start < items.length; start += size) {
    results.push(
      ...(await Promise.all(items.slice(start, start + size).map(task))),
    );
  }
  return results;
}
