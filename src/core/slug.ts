// Slugs and domains (ADR-0003, spec #11). A Company's slug names its file and
// never changes; its domain is what `add` dedupes on, whichever source calls it.
// slugify, domainOf and normalizeWebsite are v0's, ported from commit 3cea98e.
import { z } from "zod";

const MAX_SLUG_LENGTH = 64;

/**
 * A slug as stored: lowercase letters and digits in dash-separated runs, such as
 * `northwind-ai`. Company slugs, Person ids and Criterion ids all take this shape.
 */
export const SlugSchema = z
  .string()
  .regex(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    "use lowercase letters, digits and dashes",
  );

/**
 * A name as a kebab-case slug: `Northwind AI` is `northwind-ai`, and accents
 * fold to their plain letters, so `Zoë` is `zoe`. Any other character outside
 * a-z and 0-9 is a separator. Empty when nothing survives.
 */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH);
}

/** `slug`, or the first of `slug-2`, `slug-3`, ... that no Company has taken. */
export function unusedSlug(slug: string, taken: ReadonlySet<string>): string {
  if (!taken.has(slug)) return slug;
  let n = 2;
  while (taken.has(`${slug}-${n}`)) n += 1;
  return `${slug}-${n}`;
}

/** A website's host, lowercased and without `www.`; empty when it doesn't parse as one. */
export function domainOf(website: string): string {
  if (!website) return "";
  try {
    const url = /^https?:\/\//i.test(website) ? website : `https://${website}`;
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

/** A website as stored: trimmed, with a scheme and no trailing slash. */
export function normalizeWebsite(website: string): string {
  const trimmed = website.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}
