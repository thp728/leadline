// Company files (ADR-0003): `companies/<slug>.json`, one per Company, and a commit
// for every write. Every read refuses a file newer than this Leadline (ADR-0008).
import { readdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { type Company, parseCompany } from "../core/company.ts";
import { LeadlineError } from "../core/errors.ts";
import type { DataRepo } from "./data-repo.ts";
import { commitFiles } from "./lib/git.ts";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Every Company in the Data repo, by slug. */
export async function readCompanies(
  repo: Pick<DataRepo, "dir">,
): Promise<Company[]> {
  let names: string[];
  try {
    names = await readdir(join(repo.dir, "companies"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const slugs = names
    .filter((name) => name.endsWith(".json"))
    .map((name) => basename(name, ".json"))
    .sort();
  return Promise.all(slugs.map((slug) => readCompanyFile(repo.dir, slug)));
}

/** The Company with `slug`, or a LeadlineError saying there is none. */
export async function readCompany(
  repo: Pick<DataRepo, "dir">,
  slug: string,
): Promise<Company> {
  try {
    if (SLUG.test(slug)) return await readCompanyFile(repo.dir, slug);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  throw new LeadlineError(`The Data repo has no Company \`${slug}\`.`, [
    "Run `leadline list` to see every Company's slug",
  ]);
}

/**
 * Writes each Company to its file and commits them together with `message`,
 * named as `<command>: <subject>`. One call is one commit, so a command that
 * writes many Companies, such as an import, is undone by reverting it.
 */
export async function writeCompanies(
  repo: DataRepo,
  companies: readonly Company[],
  message: string,
): Promise<void> {
  await Promise.all(
    companies.map((company) =>
      writeFile(
        join(repo.dir, companyPath(company.slug)),
        `${JSON.stringify(company, null, 2)}\n`,
      ),
    ),
  );
  await commitFiles(
    repo.dir,
    companies.map(({ slug }) => companyPath(slug)),
    message,
    repo.env,
  );
}

function companyPath(slug: string): string {
  return join("companies", `${slug}.json`);
}

async function readCompanyFile(dir: string, slug: string): Promise<Company> {
  const file = join(dir, companyPath(slug));
  const source = await readFile(file, "utf8");
  let raw: unknown;
  try {
    raw = JSON.parse(source);
  } catch (error) {
    throw new LeadlineError(
      `${file} isn't valid JSON: ${(error as Error).message}`,
      [`Fix ${file}, then run the command again`],
    );
  }
  const company = parseCompany(raw, file);
  if (company.slug !== slug) {
    throw new LeadlineError(
      `${file} has slug \`${company.slug}\`, but a Company's file is named by its slug.`,
      [`Set slug in ${file} back to \`${slug}\`, since a slug never changes`],
    );
  }
  return company;
}
