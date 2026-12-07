// A Company's open roles and the probes that find them (`leadline probe`). The
// sources module does the fetching and returns a ProbeResult; `recordProbe`
// turns it into the Company's next state. Pure: the caller writes the result.
import type { z } from "zod";
import type { Company } from "./company.ts";
import type {
  ATS,
  ProbeSchema,
  RoleSchema,
  RolesSchema,
} from "./lib/probe-schemas.ts";

export type Ats = (typeof ATS)[number];
export type Role = z.infer<typeof RoleSchema>;
export type Roles = z.infer<typeof RolesSchema>;
export type Probe = z.infer<typeof ProbeSchema>;

/** The board a probe found and the roles it read from the board's API. */
export interface Board {
  readonly ats: Ats;
  readonly boardId: string;
  readonly foundOn: string;
  /** The board API the roles were read from. */
  readonly url: string;
  readonly items: readonly Role[];
}

/** What one probe of a Company's website found. `detail` is one sentence saying how. */
export type ProbeResult =
  | {
      readonly outcome: "found";
      readonly board: Board;
      readonly detail: string;
    }
  | { readonly outcome: "no-board" | "failed"; readonly detail: string };

/**
 * The Company after `result`, probed at `at` (ISO 8601, UTC). Every probe is
 * recorded in `probes[]`. Only a probe that found a board replaces `roles`, and
 * only when the board or its roles differ, so a failure or a page with no board
 * keeps the roles found before. `rolesChanged` says whether `roles` was replaced.
 */
export function recordProbe(
  company: Company,
  result: ProbeResult,
  at: string,
): { company: Company; rolesChanged: boolean } {
  const probes = [
    ...company.probes,
    { at, outcome: result.outcome, detail: result.detail },
  ];
  if (result.outcome !== "found" || sameBoard(company.roles, result.board)) {
    return { company: { ...company, probes }, rolesChanged: false };
  }
  const { ats, boardId, foundOn, url, items } = result.board;
  const roles: Roles = {
    ats,
    boardId,
    foundOn,
    items: [...items],
    source: ats,
    url,
    fetchedAt: at,
  };
  return { company: { ...company, roles, probes }, rolesChanged: true };
}

/** Whether `title` names one of the Profile's `roles`: a case-insensitive substring match. */
export function matchesProfileRole(
  title: string,
  profileRoles: readonly string[],
): boolean {
  const lower = title.toLowerCase();
  return profileRoles.some((role) => lower.includes(role.toLowerCase()));
}

function sameBoard(roles: Roles | null, board: Board): boolean {
  if (roles === null) return false;
  const shape = ({ ats, boardId, foundOn, url, items }: Board) =>
    JSON.stringify([
      ats,
      boardId,
      foundOn,
      url,
      items.map(({ title, location, url }) => [title, location, url]),
    ]);
  return shape(roles) === shape(board);
}
