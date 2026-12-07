// The job-board probe: finds the board a Company's website links and reads its
// open roles. Ported from v0's `enrichCompany` (lib/ingest.mjs at 3cea98e). It
// only fetches and reports; `recordProbe` in core decides what the Company keeps.
import type { Ats, ProbeResult, Role } from "../core/roles.ts";
import { boardApi, detectBoard, readRoles } from "./lib/boards.ts";

/** The `fetch` a probe uses; tests pass one that answers from made-up pages. */
export type Fetch = typeof fetch;

const HEADERS = { "user-agent": "leadline (job-search research)" };
const TIMEOUT_MS = 12_000;

/**
 * Probes `website`: reads the homepage, then `/careers`, then `/jobs`, until one
 * links a Greenhouse, Ashby or Lever board, then reads the board's roles from
 * its public API. Never throws for a network problem; that is a `failed` result.
 */
export async function probeWebsite(
  website: string,
  options: { readonly fetch?: Fetch | undefined } = {},
): Promise<ProbeResult> {
  const get = (url: string) =>
    (options.fetch ?? fetch)(url, {
      headers: HEADERS,
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  const base = website.replace(/\/+$/, "");
  const pages = [base, `${base}/careers`, `${base}/jobs`];

  const read: string[] = [];
  const unread: string[] = [];
  for (const url of pages) {
    let html: string;
    try {
      const response = await get(url);
      if (!response.ok) {
        unread.push(`${url} answered HTTP ${response.status}`);
        continue;
      }
      html = await response.text();
    } catch (error) {
      unread.push(`${url} failed: ${reason(error)}`);
      continue;
    }
    read.push(url);
    const board = detectBoard(html);
    if (board) return readBoard({ ...board, foundOn: url }, get);
  }

  if (read.length === 0) {
    return {
      outcome: "failed",
      detail: `Could not read any of the website's pages: ${unread.join("; ")}.`,
    };
  }
  return {
    outcome: "no-board",
    detail: `No Greenhouse, Ashby or Lever board is linked from ${read.join(", ")}.`,
  };
}

async function readBoard(
  found: {
    readonly ats: Ats;
    readonly boardId: string;
    readonly foundOn: string;
  },
  get: (url: string) => Promise<Response>,
): Promise<ProbeResult> {
  const board = { ...found, url: boardApi(found.ats, found.boardId) };
  const named = `the ${board.ats} board \`${board.boardId}\` linked on ${board.foundOn}`;
  let body: unknown;
  try {
    const response = await get(board.url);
    if (!response.ok) {
      return {
        outcome: "failed",
        detail: `Found ${named}, but its API answered HTTP ${response.status}.`,
      };
    }
    body = await response.json();
  } catch (error) {
    return {
      outcome: "failed",
      detail: `Found ${named}, but reading its API failed: ${reason(error)}.`,
    };
  }
  let items: Role[];
  try {
    items = readRoles(board.ats, body);
  } catch {
    return {
      outcome: "failed",
      detail: `Found ${named}, but its API's answer isn't a ${board.ats} job list.`,
    };
  }
  const count = `${items.length} role${items.length === 1 ? "" : "s"}`;
  return {
    outcome: "found",
    board: { ...board, items },
    detail: `Read ${count} from ${named}.`,
  };
}

/** A network error's reason in a few words, such as `ECONNREFUSED`. */
function reason(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const cause = error.cause;
  if (cause instanceof Error) {
    return (cause as NodeJS.ErrnoException).code ?? cause.message;
  }
  return error.message;
}
