// Company files (ADR-0003): `companies/<slug>.json`, one per Company, and a commit
// for every write. Every read refuses a file newer than this Leadline (ADR-0008).
import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { type Company, parseCompany } from "../core/company.ts";
import { LeadlineError } from "../core/errors.ts";
import { SlugSchema } from "../core/slug.ts";
import type { DataRepo } from "./data-repo.ts";
import { commitFiles, unstageFiles } from "./lib/git.ts";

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
    if (SlugSchema.safeParse(slug).success) {
      return await readCompanyFile(repo.dir, slug);
    }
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
 * writes many Companies, such as an import, is undone by reverting it. If the
 * commit fails, it puts every file back as it was, deleting any it created,
 * and rethrows, so a failed write leaves the Data repo unchanged.
 */
export async function writeCompanies(
  repo: DataRepo,
  companies: readonly Company[],
  message: string,
): Promise<void> {
  const paths = companies.map(({ slug }) => companyPath(slug));
  const before = await Promise.all(
    paths.map((path) => readFileOrUndefined(join(repo.dir, path))),
  );
  try {
    await Promise.all(
      companies.map((company) =>
        writeFile(
          join(repo.dir, companyPath(company.slug)),
          `${JSON.stringify(company, null, 2)}\n`,
        ),
      ),
    );
    await commitFiles(repo.dir, paths, message, repo.env);
  } catch (error) {
    await unstageFiles(repo.dir, paths, repo.env);
    await Promise.all(
      paths.map((path, i) => {
        const file = join(repo.dir, path);
        const source = before[i];
        return source === undefined
          ? rm(file, { force: true })
          : writeFile(file, source);
      }),
    );
    throw error;
  }
}

async function readFileOrUndefined(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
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
