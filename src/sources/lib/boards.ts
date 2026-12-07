// The job boards a probe can read: how a page links each one, and how to read
// its open roles from the board's public JSON API. Ported from v0's `detectAts`
// and `rolesFor` (lib/ingest.mjs at 3cea98e), kept to the boards with an API.
import { z } from "zod";
import type { Ats, Role } from "../../core/roles.ts";

const ID = "([a-z0-9_-]+)";

// Embeds first, so `boards.greenhouse.io/embed/...` is never read as a board called `embed`.
const LINKS: readonly { ats: Ats; pattern: RegExp }[] = [
  {
    ats: "greenhouse",
    pattern: new RegExp(
      `greenhouse\\.io/embed/job_board(?:/js)?\\?for=${ID}`,
      "i",
    ),
  },
  {
    ats: "greenhouse",
    pattern: new RegExp(
      `(?:boards|job-boards)\\.greenhouse\\.io/(?!embed\\b)${ID}`,
      "i",
    ),
  },
  { ats: "ashby", pattern: new RegExp(`jobs\\.ashbyhq\\.com/${ID}`, "i") },
  { ats: "lever", pattern: new RegExp(`jobs\\.lever\\.co/${ID}`, "i") },
];

/** The first supported board `html` links, or null. */
export function detectBoard(
  html: string,
): { ats: Ats; boardId: string } | null {
  for (const { ats, pattern } of LINKS) {
    const match = html.match(pattern);
    if (match?.[1]) return { ats, boardId: match[1] };
  }
  return null;
}

/** The public API that lists a board's open roles. */
export function boardApi(ats: Ats, boardId: string): string {
  const id = encodeURIComponent(boardId);
  switch (ats) {
    case "greenhouse":
      return `https://boards-api.greenhouse.io/v1/boards/${id}/jobs`;
    case "ashby":
      return `https://api.ashbyhq.com/posting-api/job-board/${id}`;
    case "lever":
      return `https://api.lever.co/v0/postings/${id}?mode=json`;
  }
}

const title = z.string().trim().min(1);
const maybe = z.string().nullish();

const GreenhouseBoard = z.object({
  jobs: z.array(
    z.object({
      title,
      location: z.object({ name: maybe }).nullish(),
      absolute_url: maybe,
    }),
  ),
});

const AshbyBoard = z.object({
  jobs: z.array(
    z.object({ title, location: maybe, jobUrl: maybe, applyUrl: maybe }),
  ),
});

const LeverBoard = z.array(
  z.object({
    text: title,
    categories: z.object({ location: maybe }).nullish(),
    hostedUrl: maybe,
    applyUrl: maybe,
  }),
);

/**
 * The roles in a board API's parsed JSON body. Throws a ZodError when the
 * body isn't the shape that board's API returns.
 */
export function readRoles(ats: Ats, body: unknown): Role[] {
  switch (ats) {
    case "greenhouse":
      return GreenhouseBoard.parse(body).jobs.map((job) => ({
        title: job.title,
        location: job.location?.name ?? null,
        url: job.absolute_url ?? null,
      }));
    case "ashby":
      return AshbyBoard.parse(body).jobs.map((job) => ({
        title: job.title,
        location: job.location ?? null,
        url: job.jobUrl ?? job.applyUrl ?? null,
      }));
    case "lever":
      return LeverBoard.parse(body).map((posting) => ({
        title: posting.text,
        location: posting.categories?.location ?? null,
        url: posting.hostedUrl ?? posting.applyUrl ?? null,
      }));
  }
}
