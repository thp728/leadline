import { z } from "zod";
import { LeadlineError } from "../../core/errors.ts";
import { addPerson } from "../../core/person.ts";
import { readCompany, writeCompanies } from "../../data/companies.ts";
import { openDataRepo } from "../../data/data-repo.ts";
import { defineCommand } from "./command.ts";

// `person add` is the only person command, so `add` is a positional the input
// checks rather than a second level in the command table.
export const person = defineCommand({
  name: "person",
  hint: "Run `leadline person add <slug> --name <name>` to add someone at a Company",
  usage:
    "leadline person add <slug> --name <name> [--role <role>] [--handle <handle>] [--email <email>] [--source <label>] [--source-url <url>]",
  example:
    'leadline person add acme-robotics --name "Jane Doe" --role Founder --email jane@acme.example --source team-page',
  positionals: ["action", "slug"],
  flags: {
    name: { type: "string", value: "<name>", does: "The Person's name" },
    role: {
      type: "string",
      value: "<role>",
      does: "Their role, such as Founder",
    },
    handle: {
      type: "string",
      value: "<handle>",
      does: "A social handle; needs --source",
    },
    email: {
      type: "string",
      value: "<email>",
      does: "Their email, recorded as unverified; needs --source",
    },
    source: {
      type: "string",
      value: "<label>",
      does: "Where the details came from, such as team-page (default: manual)",
    },
    "source-url": {
      type: "string",
      value: "<url>",
      does: "The page the details came from",
    },
  },
  input: z.object({
    action: z.literal("add", { error: "the only person command is `add`" }),
    slug: z.string().trim().min(1),
    name: z.string().trim().min(1),
    role: z.string().trim().min(1).optional(),
    handle: z.string().trim().min(1).optional(),
    email: z.email().optional(),
    source: z.string().trim().min(1).optional(),
    "source-url": z.url().optional(),
  }),
  async handle(input, { env, dataDir }) {
    const repo = await openDataRepo(dataDir, env);
    if (input["source-url"] && !input.source) {
      throw new LeadlineError(
        "--source-url needs --source <label> to say what the page is.",
        [helpLine(input.slug)],
      );
    }
    const now = new Date().toISOString();
    const source = input.source
      ? {
          source: input.source,
          url: input["source-url"] ?? null,
          fetchedAt: now,
        }
      : null;
    const { outcome, company, person } = addPerson(
      await readCompany(repo, input.slug),
      {
        name: input.name,
        role: input.role,
        handle: input.handle,
        email: input.email,
        source,
      },
      now,
    );
    const help = [`Run \`leadline show ${company.slug}\` to see its People`];
    if (outcome === "unchanged") {
      return {
        company: company.slug,
        person: person.id,
        result: "already added, so nothing changed",
        help,
      };
    }
    const commit = `person add: ${company.slug} ${person.id}`;
    await writeCompanies(repo, [company], commit);
    return {
      company: company.slug,
      person: person.id,
      verified: person.verified,
      result: "added",
      commit,
      help,
    };
  },
});

function helpLine(slug: string): string {
  return `Run \`leadline person add ${slug} --name <name> --source-url <url> --source <label>\``;
}
