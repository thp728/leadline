import type { z } from "zod";
import { LeadlineError } from "../errors.ts";

/**
 * Checks a data file's `schemaVersion` before its shape (ADR-0008): a file newer
 * than this Leadline understands is refused, naming the file, rather than read
 * and later written back without the fields this version doesn't know.
 */
export function refuseNewerSchema(
  raw: unknown,
  current: number,
  file: string,
): void {
  const version =
    typeof raw === "object" && raw !== null && "schemaVersion" in raw
      ? raw.schemaVersion
      : undefined;
  if (typeof version === "number" && version > current) {
    throw new LeadlineError(
      `${file} has schemaVersion ${version}, but this Leadline reads only up to ${current}, so upgrade Leadline.`,
      ["Run `pnpm add --global @thp728/leadline@latest` to upgrade Leadline"],
    );
  }
}

/** Parses `raw` with `schema`, or throws naming the file and the first bad field. */
export function parseFile<T>(
  schema: z.ZodType<T>,
  raw: unknown,
  file: string,
): T {
  const result = schema.safeParse(raw);
  if (result.success) return result.data;
  const [issue] = result.error.issues;
  const field = issue ? fieldName(issue.path) : "";
  const detail = issue?.message ?? "invalid";
  throw new LeadlineError(
    field
      ? `${file} has a bad ${field}: ${detail}.`
      : `${file} is malformed: ${detail}.`,
    [`Fix ${field || "the file"} in ${file}, then run the command again`],
  );
}

/** Renders a Zod issue path as `criteria[0].id`. */
function fieldName(path: readonly PropertyKey[]): string {
  return path
    .map((key, i) =>
      typeof key === "number"
        ? `[${key}]`
        : `${i > 0 ? "." : ""}${String(key)}`,
    )
    .join("");
}
