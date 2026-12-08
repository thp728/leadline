// The `leadline` skill at skills/leadline/ (ADR-0004, ADR-0007): its file
// layout, its contract with the CLI it teaches, its coverage of every command,
// and the names it must never carry (ADR-0003).
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { CHANNELS, MOVE_KINDS } from "../../core/move.ts";
import { STATUSES } from "../../core/transitions.ts";
import { VERDICT_VALUES } from "../../core/verdict.ts";
import { run } from "../run.ts";

const SKILL_DIR = fileURLToPath(
  new URL("../../../skills/leadline/", import.meta.url),
);
const GLOSSARY = fileURLToPath(
  new URL("../../../GLOSSARY.md", import.meta.url),
);
const TODAY = "2026-12-07";

/** Every file in the skill, by name, as the installer copies them. */
function skillFiles(): Map<string, string> {
  return new Map(
    readdirSync(SKILL_DIR).map((name) => [
      name,
      readFileSync(`${SKILL_DIR}${name}`, "utf8"),
    ]),
  );
}

function skillText(): string {
  return [...skillFiles().values()].join("\n");
}

// ---------------------------------------------------------------------------
// Reading command lines out of Markdown

/**
 * Every `leadline` command line the text names: each inline code span, and
 * each line of a fenced block, that starts with the word `leadline`. Prose
 * that only mentions the name is not a command line.
 */
function commandLines(markdown: string): string[] {
  const lines: string[] = [];
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (line.trimStart().startsWith("```")) {
      fenced = !fenced;
      continue;
    }
    if (fenced) {
      if (/^leadline(\s|$)/.test(line.trim())) lines.push(line.trim());
      continue;
    }
    for (const [, span] of line.matchAll(/`([^`]+)`/g)) {
      if (span !== undefined && /^leadline(\s|$)/.test(span)) lines.push(span);
    }
  }
  return lines;
}

/** Splits a command line into words the way a shell would, honouring quotes. */
function words(line: string): string[] {
  const found: string[] = [];
  for (const [, double, single, bare] of line.matchAll(
    /"([^"]*)"|'([^']*)'|(\S+)/g,
  )) {
    found.push(double ?? single ?? bare ?? "");
  }
  return found;
}

const placeholder = (word: string) => /^<[^>]+>$/.test(word);

/** Values the CLI accepts, from the domain core's own lists. */
const FLAG_VALUES: Readonly<Record<string, readonly string[]>> = {
  verdict: VERDICT_VALUES,
  channel: CHANNELS,
  status: STATUSES,
};
const POSITIONAL_VALUES: Readonly<
  Record<string, Readonly<Record<number, readonly string[]>>>
> = {
  log: { 1: MOVE_KINDS },
  status: { 1: STATUSES },
};

/**
 * Checks one command line against the CLI: the dispatcher parses it with
 * `--help` appended, so an unknown command, an unknown flag or too many
 * arguments exits 2 without running anything. Then fixed words from the usage
 * line (`person add`, `import yc`) and literal values (a Move kind, a Status,
 * a Verdict, a channel) are checked. Returns why it was refused, or null.
 */
async function refusal(line: string): Promise<string | null> {
  const [, ...args] = words(line);
  if (args.length === 1 && args[0] === "--version") {
    const { exitCode } = await run(args, {}, TODAY);
    return exitCode === 0 ? null : `exit ${exitCode}`;
  }
  const help = await run([...args, "--help", "--json"], {}, TODAY);
  const document = JSON.parse(help.stdout) as {
    error?: string;
    usage?: string;
  };
  if (help.exitCode !== 0) return document.error ?? `exit ${help.exitCode}`;

  const named = args[0] !== undefined && !args[0].startsWith("-");
  if (!named) return null;
  const [command, ...rest] = args;
  const usageWords = words(document.usage ?? "").slice(2);
  for (const [i, word] of usageWords.entries()) {
    if (word.startsWith("-") || word.startsWith("[")) break;
    if (/^[a-z]+$/.test(word) && rest[i] !== word) {
      return `\`leadline ${command}\` takes \`${word}\` there, not \`${rest[i]}\``;
    }
  }
  for (const [i, allowed] of Object.entries(
    POSITIONAL_VALUES[command ?? ""] ?? {},
  )) {
    const value = rest[Number(i)];
    if (value !== undefined && !placeholder(value) && !allowed.includes(value))
      return `\`${value}\` is not one of ${allowed.join(", ")}`;
  }
  for (const [i, word] of rest.entries()) {
    const allowed = FLAG_VALUES[word.replace(/^--/, "")];
    const value = rest[i + 1];
    if (!word.startsWith("--") || !allowed || value === undefined) continue;
    if (!placeholder(value) && !allowed.includes(value))
      return `${word} \`${value}\` is not one of ${allowed.join(", ")}`;
  }
  return null;
}

/** Every command line in `markdown` the CLI refuses, with the reason. */
async function refusals(markdown: string): Promise<string[]> {
  const refused: string[] = [];
  for (const line of commandLines(markdown)) {
    const reason = await refusal(line);
    if (reason !== null) refused.push(`${line}: ${reason}`);
  }
  return refused;
}

describe("the contract test", () => {
  test("reads command lines from code spans and fenced blocks, not prose", () => {
    const markdown = [
      "Run `leadline show <slug>` first; the leadline skill says so.",
      "```sh",
      'leadline add "Acme Robotics" --website acme.example',
      "```",
    ].join("\n");
    expect(commandLines(markdown)).toEqual([
      "leadline show <slug>",
      'leadline add "Acme Robotics" --website acme.example',
    ]);
  });

  test.each([
    ["a made-up command", "`leadline shortlist <slug>`"],
    ["a made-up flag", "`leadline judge <slug> --score 3`"],
    ["too many arguments", "`leadline open <slug> now`"],
    ["a wrong fixed word", "`leadline person remove <slug>`"],
    ["a made-up Move kind", "`leadline log <slug> emailed`"],
    ["a made-up Status", "`leadline status <slug> shortlisted`"],
    ["a made-up Verdict", "`leadline judge <slug> --verdict great`"],
    ["a made-up flag on the home view", "`leadline --today`"],
  ])("refuses %s", async (_case, markdown) => {
    expect(await refusals(markdown)).toHaveLength(1);
  });

  test("passes real command lines, placeholders and all", async () => {
    const markdown = [
      "`leadline`",
      "`leadline --version`",
      "`leadline import yc --limit 20`",
      "`leadline person add <slug> --name <name> --source <label>`",
      "`leadline log <slug> applied --role <role> --url <url>`",
      "`leadline status <slug> parked --until <YYYY-MM-DD>`",
      "`leadline judge <slug> --verdict strong --reason <criterion>=<text>`",
    ].join("\n");
    expect(await refusals(markdown)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// The skill itself

describe("the leadline skill", () => {
  test("is SKILL.md and its four topic files, nothing else", () => {
    expect([...skillFiles().keys()].sort()).toEqual([
      "SKILL.md",
      "choosing.md",
      "remembering.md",
      "setup.md",
      "writing.md",
    ]);
  });

  test("has frontmatter naming it leadline, with a description", () => {
    const skill = skillFiles().get("SKILL.md") ?? "";
    const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(skill)?.[1] ?? "";
    const field = (key: string) =>
      new RegExp(`^${key}: (.+)$`, "m").exec(frontmatter)?.[1]?.trim();
    expect(field("name")).toBe("leadline");
    const description = field("description") ?? "";
    expect(description.length).toBeGreaterThan(0);
    expect(description.length).toBeLessThanOrEqual(1024);
  });

  test("routes to every topic file, and every link it makes resolves", () => {
    const files = skillFiles();
    const linked = (markdown: string) =>
      [...markdown.matchAll(/\]\(([^)#\s]+)(#[^)]*)?\)/g)]
        .map(([, target]) => target ?? "")
        .filter((target) => !/^[a-z]+:/.test(target));
    const fromRouter = linked(files.get("SKILL.md") ?? "");
    for (const topic of [...files.keys()].filter((n) => n !== "SKILL.md")) {
      expect(fromRouter).toContain(topic);
    }
    for (const markdown of files.values()) {
      for (const target of linked(markdown)) {
        expect([...files.keys()]).toContain(target);
      }
    }
  });

  test("names only command lines the CLI accepts", async () => {
    expect(commandLines(skillText()).length).toBeGreaterThan(0);
    expect(await refusals(skillText())).toEqual([]);
  });

  test("covers every command, the home view and --version", async () => {
    // An unknown command's error lists every command's hint, one per command.
    const unknown = await run(["no-such-command", "--json"], {}, TODAY);
    const { help } = JSON.parse(unknown.stdout) as { help: string[] };
    const cliCommands = help.map(
      (hint) => /`leadline ([^\s`]+)/.exec(hint)?.[1],
    );
    expect(cliCommands.length).toBeGreaterThan(10);

    const named = commandLines(skillText()).map((line) => words(line));
    const skillCommands = new Set(named.map(([, command]) => command));
    for (const command of cliCommands) expect(skillCommands).toContain(command);
    expect(named.some((line) => line.length === 1)).toBe(true);
    expect(named.some(([, flag]) => flag === "--version")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// No real names (ADR-0003)
//
// Two checks, each with its own blind spot:
// - A proper-noun allowlist over prose: a capitalized word that doesn't start a
//   sentence must be a GLOSSARY.md term or a known tool name. It catches an
//   unlisted real name in the middle of a sentence, and misses one that starts
//   a sentence, is written in lower case, or sits in a code span.
// - A denylist of common real cities, well-known companies and job titles,
//   matched case-insensitively everywhere, code included. It catches those
//   wherever they appear, and misses anything not on the list.

/** Glossary terms (`**Next action**:`), split into words. */
function glossaryWords(): Set<string> {
  const glossary = readFileSync(GLOSSARY, "utf8");
  return new Set(
    [...glossary.matchAll(/^\*\*([^*]+)\*\*:/gm)].flatMap(([, term]) =>
      (term ?? "").split(/\s+/),
    ),
  );
}

/** Tools and formats the skill may name: none is a user's company. */
const TOOL_NAMES = new Set([
  "Leadline",
  "CLI",
  "Git",
  "GitHub",
  "LinkedIn",
  "YC",
  "Node",
  "TOON",
  "JSON",
  "TOML",
  "UI",
  "URL",
  "M2",
  "README",
  "SKILL",
]);

/** Capitalized words in prose that don't start a sentence or a list item. */
function midSentenceProperNouns(markdown: string): string[] {
  const prose = markdown
    .replace(/^---\n[\s\S]*?\n---\n/, "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`[^`]*`/g, " code ")
    .replace(/\]\([^)]*\)/g, "]")
    .replace(/https?:\/\/\S+/g, " ");
  const found: string[] = [];
  for (const line of prose.split("\n")) {
    const text = line.replace(/^\s*(#+|[-*]|\d+\.|>|\|)?\s*/, "");
    for (const match of text.matchAll(/\b[A-Z][\w-]*/g)) {
      const before = text.slice(0, match.index).replace(/[\s*_([]+$/, "");
      // A quote, such as a heading or a line of output, starts afresh.
      if (before === "" || /[.:?!|"]$/.test(before)) continue;
      found.push(match[0]);
    }
  }
  return found;
}

const REAL_NAMES = [
  // Cities
  "San Francisco",
  "New York",
  "Los Angeles",
  "Seattle",
  "Austin",
  "Boston",
  "Chicago",
  "Denver",
  "Toronto",
  "Vancouver",
  "London",
  "Berlin",
  "Paris",
  "Amsterdam",
  "Dublin",
  "Munich",
  "Stockholm",
  "Zurich",
  "Bangalore",
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Pune",
  "Hyderabad",
  "Singapore",
  "Sydney",
  "Tokyo",
  "Tel Aviv",
  // Companies
  "Google",
  "Alphabet",
  "Meta",
  "Facebook",
  "Apple",
  "Amazon",
  "Microsoft",
  "Netflix",
  "Stripe",
  "OpenAI",
  "Anthropic",
  "Airbnb",
  "Uber",
  "Shopify",
  "Salesforce",
  "Greenhouse",
  "Ashby",
  "Lever",
  "Y Combinator",
  // Job titles
  "engineer",
  "developer",
  "designer",
  "product manager",
  "program manager",
  "data scientist",
  "analyst",
  "architect",
  "frontend",
  "backend",
  "full-stack",
  "devops",
  "staff",
];

describe("no real names in the skill", () => {
  test("every mid-sentence proper noun is a glossary term or a tool", () => {
    const allowed = new Set([...glossaryWords(), ...TOOL_NAMES]);
    // A glossary term's plural: Companies, Statuses, Criteria, People.
    const singulars = (word: string) => [
      word,
      word.replace(/ies$/, "y"),
      word.replace(/s$/, ""),
      word.replace(/es$/, ""),
      word.replace(/a$/, "on"),
      word === "People" ? "Person" : word,
    ];
    const unknown = midSentenceProperNouns(skillText()).filter(
      (word) => !singulars(word).some((singular) => allowed.has(singular)),
    );
    expect([...new Set(unknown)]).toEqual([]);
  });

  test("names no common real city, company or job title", () => {
    const text = skillText().toLowerCase();
    const found = REAL_NAMES.filter((name) =>
      new RegExp(`\\b${name.toLowerCase()}s?\\b`).test(text),
    );
    expect(found).toEqual([]);
  });

  test("the proper-noun check catches a real name mid-sentence", () => {
    expect(
      midSentenceProperNouns("Write to the founder at Vantorix in Quexford."),
    ).toEqual(["Vantorix", "Quexford"]);
  });
});
