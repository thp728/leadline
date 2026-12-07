// The Verdict (ADR-0002): the user's judgment of a Company's fit, the day it was
// judged, and one reason per Criterion in the Profile (ADR-0003). `unknown` is a
// reason. Re-judging overwrites; the Data repo's history keeps the old Verdict.
import type { z } from "zod";
import type { Company } from "./company.ts";
import { LeadlineError } from "./errors.ts";
import {
  UNKNOWN_REASON,
  VERDICT_VALUES,
  VerdictSchema,
} from "./lib/verdict-schema.ts";
import type { Criterion } from "./profile.ts";

export { UNKNOWN_REASON, VERDICT_VALUES };

export type Verdict = z.infer<typeof VerdictSchema>;
export type VerdictValue = Verdict["value"];

export interface JudgeInput {
  readonly value: VerdictValue;
  /** One `<criterion>=<text>` per Criterion, as `--reason` gives them. */
  readonly reasons: readonly string[];
  /** The local calendar day, `YYYY-MM-DD`. */
  readonly today: string;
}

/**
 * What `judge` did: `judged` the Company, or left it `unchanged` because it
 * already had this value with these reasons. Only `unchanged` leaves nothing
 * to write.
 */
export interface JudgeResult {
  readonly outcome: "judged" | "unchanged";
  readonly company: Company;
}

/**
 * Sets `company`'s Verdict from `input`, with its reasons in the order of
 * `criteria`. Refuses, naming the ids, a reason for a Criterion the Profile
 * lacks or a Criterion with no reason, so a Verdict always answers the whole
 * Profile. Pure: the caller writes and commits the result.
 */
export function judge(
  company: Company,
  criteria: readonly Criterion[],
  input: JudgeInput,
): JudgeResult {
  const ids = criteria.map(({ id }) => id);
  const usage = `Run \`leadline judge ${company.slug} --verdict ${input.value} ${ids.map((id) => `--reason ${id}=<text>`).join(" ")}\`, giving \`${UNKNOWN_REASON}\` where you don't know`;
  const given = parseReasons(input.reasons, ids[0] ?? "criterion", usage);

  const unknown = [...given.keys()].filter((id) => !ids.includes(id));
  if (unknown.length > 0) {
    throw new LeadlineError(
      `--reason got ${list(unknown.map((id) => `\`${id}\``))}, which ${unknown.length === 1 ? "isn't a Criterion" : "aren't Criteria"} in the Profile; its Criteria are ${list(ids)}.`,
      [
        usage,
        "Add a Criterion to profile.toml first if you want to judge on it",
      ],
    );
  }
  const missing = ids.filter((id) => !given.has(id));
  if (missing.length > 0) {
    throw new LeadlineError(
      `A Verdict needs a reason for every Criterion, but got none for ${list(missing)}; give \`${UNKNOWN_REASON}\` where you don't know.`,
      [usage],
    );
  }

  const reasons = Object.fromEntries(ids.map((id) => [id, given.get(id)]));
  const current = company.verdict;
  if (
    current?.value === input.value &&
    Object.keys(current.reasons).length === ids.length &&
    ids.every((id) => current.reasons[id] === reasons[id])
  ) {
    return { outcome: "unchanged", company };
  }
  const verdict = VerdictSchema.parse({
    value: input.value,
    judgedOn: input.today,
    reasons,
  });
  return { outcome: "judged", company: { ...company, verdict } };
}

/** Splits each `<criterion>=<text>`, refusing one without `=`, with no text, or given twice. */
function parseReasons(
  raw: readonly string[],
  example: string,
  usage: string,
): Map<string, string> {
  const given = new Map<string, string>();
  const idOf = (reason: string) =>
    reason.slice(0, Math.max(reason.indexOf("="), 0)).trim();
  for (const reason of raw) {
    const id = idOf(reason);
    const text = reason.slice(reason.indexOf("=") + 1).trim();
    if (!id) {
      throw new LeadlineError(
        `--reason got \`${reason}\`, but a reason is \`<criterion>=<text>\`, such as \`${example}=${UNKNOWN_REASON}\`.`,
        [usage],
      );
    }
    if (!text) {
      throw new LeadlineError(
        `--reason gave \`${id}\` no text; give \`${id}=${UNKNOWN_REASON}\` if you don't know yet.`,
        [usage],
      );
    }
    if (given.has(id)) {
      const count = raw.filter((other) => idOf(other) === id).length;
      throw new LeadlineError(
        `--reason got ${count} reasons for \`${id}\`; give one per Criterion.`,
        [usage],
      );
    }
    given.set(id, text);
  }
  return given;
}

function list(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
