// Sharing the Data repo between machines (ADR-0003): pull with a rebase, then
// push to the Data repo's own remote. Any machine may write; the history is the undo.
import { LeadlineError } from "../core/errors.ts";
import type { DataRepo } from "./data-repo.ts";
import {
  commitsBetween,
  configValue,
  currentBranch,
  fetchRemote,
  pushBranch,
  rebaseOnto,
  remotes,
  resolveCommit,
  uncommittedFiles,
} from "./lib/git.ts";

/** One commit sync moved. */
export interface SyncedCommit {
  /** The abbreviated commit hash. */
  readonly commit: string;
  /** Its subject, which names the change, such as `add: acme-robotics`. */
  readonly message: string;
}

export interface SyncResult {
  readonly remote: string;
  /** The remote's commits this repo didn't have, oldest first. */
  readonly pulled: readonly SyncedCommit[];
  /** This repo's commits the remote didn't have, oldest first, as rebased. */
  readonly pushed: readonly SyncedCommit[];
}

/**
 * Pulls `repo` with a rebase, then pushes it. Refuses, leaving the repo as it
 * was, when it has no remote, has uncommitted changes, or the rebase conflicts.
 */
export async function syncDataRepo(repo: DataRepo): Promise<SyncResult> {
  const { dir, env } = repo;
  const names = await remotes(dir, env);
  if (names.length === 0) {
    throw new LeadlineError(
      `The Data repo at ${dir} has no Git remote, so there is nowhere to sync it with.`,
      [
        `Run \`git -C ${dir} remote add origin <url>\` to add one, then \`leadline sync\` again`,
      ],
    );
  }
  const changed = await uncommittedFiles(dir, env);
  if (changed.length > 0) {
    throw new LeadlineError(
      `The Data repo at ${dir} has uncommitted changes to ${changed.join(", ")}, and sync won't run over them, since every Leadline write commits.`,
      [
        `Run \`git -C ${dir} status\` to see them, commit or discard them, then \`leadline sync\` again`,
      ],
    );
  }
  const branch = await currentBranch(dir, env);
  if (branch === undefined) {
    throw new LeadlineError(
      `The Data repo at ${dir} isn't on a branch, so sync can't tell what to pull and push.`,
      [`Run \`git -C ${dir} switch <branch>\`, then \`leadline sync\` again`],
    );
  }
  const { remote, remoteBranch } = await target(dir, branch, names, env);

  await fetchRemote(dir, remote, env);
  const base = await resolveCommit(
    dir,
    `refs/remotes/${remote}/${remoteBranch}`,
    env,
  );
  // A remote without the branch yet, such as a new empty one, has nothing to pull.
  const pulled = base ? await commitsBetween(dir, "HEAD", base, env) : [];
  if (base && pulled.length > 0) {
    const { conflicts } = await rebaseOnto(dir, base, env);
    if (conflicts.length > 0)
      throw conflictError(dir, remote, remoteBranch, conflicts);
  }
  const pushed = await commitsBetween(dir, base, "HEAD", env);
  if (pushed.length > 0) await pushBranch(dir, remote, remoteBranch, env);
  return { remote, pulled, pushed };
}

/**
 * The remote and branch to sync with: the branch's upstream when it has one,
 * otherwise the only remote and a branch of the same name there.
 */
async function target(
  dir: string,
  branch: string,
  names: readonly string[],
  env: NodeJS.ProcessEnv,
): Promise<{ remote: string; remoteBranch: string }> {
  const upstream = await configValue(dir, `branch.${branch}.remote`, env);
  const merge = await configValue(dir, `branch.${branch}.merge`, env);
  if (
    upstream &&
    names.includes(upstream) &&
    merge?.startsWith("refs/heads/")
  ) {
    return {
      remote: upstream,
      remoteBranch: merge.slice("refs/heads/".length),
    };
  }
  const [only] = names;
  if (names.length === 1 && only) return { remote: only, remoteBranch: branch };
  throw new LeadlineError(
    `The Data repo at ${dir} has several remotes (${names.join(", ")}) and ${branch} tracks none of them, so sync can't tell which to use.`,
    [
      `Run \`git -C ${dir} branch --set-upstream-to <remote>/${branch}\`, then \`leadline sync\` again`,
    ],
  );
}

function conflictError(
  dir: string,
  remote: string,
  remoteBranch: string,
  conflicts: readonly string[],
): LeadlineError {
  return new LeadlineError(
    `This machine and the remote both changed ${conflicts.join(", ")}, so sync stopped and left the Data repo as it was.`,
    [
      `Run \`git -C ${dir} pull --rebase ${remote} ${remoteBranch}\` and resolve the conflict by hand, then \`leadline sync\` again`,
    ],
  );
}
