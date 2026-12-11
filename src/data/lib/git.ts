// The system `git` (ADR-0007), with the user's own identity, credentials and
// remotes. Every Data repo write goes through `commitFiles`.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { LeadlineError } from "../../core/errors.ts";

const execFileAsync = promisify(execFile);

/** Runs `git -C <dir> <args>` and returns its stdout, or throws a LeadlineError. */
export async function git(
  dir: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
): Promise<string> {
  try {
    const { stdout } = await execFileAsync("git", ["-C", dir, ...args], {
      env,
    });
    return stdout;
  } catch (error) {
    const stderr = (error as { stderr?: string }).stderr?.trim();
    if (stderr && /identity unknown|Please tell me who you are/.test(stderr)) {
      throw new LeadlineError(
        `git ${args[0]} failed in ${dir}: Git has no identity to commit as, so set user.name and user.email.`,
        [
          'Run `git config --global user.name "Your Name"` and `git config --global user.email you@example.com`, then run the command again',
        ],
      );
    }
    const reason = stderr?.split("\n")[0] || (error as Error).message;
    throw new LeadlineError(`git ${args[0]} failed in ${dir}: ${reason}`, [
      `Run \`git -C ${dir} status\` to see the Data repo's state`,
    ]);
  }
}

export async function initRepo(
  dir: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  await git(dir, ["init", "--quiet"], env);
}

/**
 * Commits exactly `paths` (relative to `dir`) with `message`, which names the
 * change as `<command>: <subject>`, such as `init: data repo`.
 */
export async function commitFiles(
  dir: string,
  paths: readonly string[],
  message: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  await git(dir, ["add", "--", ...paths], env);
  await git(
    dir,
    ["commit", "--quiet", "--message", message, "--", ...paths],
    env,
  );
}

/**
 * Puts the index entries for `paths` back to HEAD's, undoing a `git add`. It
 * leaves the working tree alone and never throws, since it runs while
 * recovering from another error.
 */
export async function unstageFiles(
  dir: string,
  paths: readonly string[],
  env: NodeJS.ProcessEnv,
): Promise<void> {
  await gitOrUndefined(dir, ["reset", "--quiet", "--", ...paths], env);
}

/** The names of the repo's remotes, such as `["origin"]`. */
export async function remotes(
  dir: string,
  env: NodeJS.ProcessEnv,
): Promise<string[]> {
  return lines(await git(dir, ["remote"], env));
}

/** The paths with uncommitted changes, untracked files included, sorted. */
export async function uncommittedFiles(
  dir: string,
  env: NodeJS.ProcessEnv,
): Promise<string[]> {
  const entries = (
    await git(
      dir,
      ["status", "--porcelain=v1", "-z", "--untracked-files=all"],
      env,
    )
  ).split("\0");
  const paths: string[] = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!entry) continue;
    paths.push(entry.slice(3));
    // A rename or copy is followed by its original path, which is changed too.
    if (entry[0] === "R" || entry[0] === "C") {
      const from = entries[++i];
      if (from) paths.push(from);
    }
  }
  return paths.sort();
}

/** The checked-out branch, or undefined on a detached HEAD. */
export async function currentBranch(
  dir: string,
  env: NodeJS.ProcessEnv,
): Promise<string | undefined> {
  return (
    await gitOrUndefined(
      dir,
      ["symbolic-ref", "--quiet", "--short", "HEAD"],
      env,
    )
  )?.trim();
}

/** A Git config value, such as `branch.main.remote`, or undefined when unset. */
export async function configValue(
  dir: string,
  key: string,
  env: NodeJS.ProcessEnv,
): Promise<string | undefined> {
  return (await gitOrUndefined(dir, ["config", "--get", key], env))?.trim();
}

/** Fetches `remote`, updating its remote-tracking branches. */
export async function fetchRemote(
  dir: string,
  remote: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  await git(dir, ["fetch", "--quiet", remote], env);
}

/** The commit `ref` names, or undefined when it names none. */
export async function resolveCommit(
  dir: string,
  ref: string,
  env: NodeJS.ProcessEnv,
): Promise<string | undefined> {
  return (
    await gitOrUndefined(
      dir,
      ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`],
      env,
    )
  )?.trim();
}

/** The commits reachable from `tip` but not from `base` (all of them without one), oldest first. */
export async function commitsBetween(
  dir: string,
  base: string | undefined,
  tip: string,
  env: NodeJS.ProcessEnv,
): Promise<{ commit: string; message: string }[]> {
  const range = base === undefined ? tip : `${base}..${tip}`;
  const out = await git(
    dir,
    ["log", "--reverse", "--format=%h%x09%s", range, "--"],
    env,
  );
  return lines(out).map((line) => {
    const tab = line.indexOf("\t");
    return { commit: line.slice(0, tab), message: line.slice(tab + 1) };
  });
}

/**
 * Rebases the current branch onto `onto`. On a conflict it aborts the rebase,
 * leaving the branch and working tree as they were, and returns the
 * conflicting paths; on success it returns none.
 */
export async function rebaseOnto(
  dir: string,
  onto: string,
  env: NodeJS.ProcessEnv,
): Promise<{ conflicts: string[] }> {
  try {
    await git(dir, ["rebase", "--quiet", onto], env);
    return { conflicts: [] };
  } catch (error) {
    const conflicts = lines(
      (await gitOrUndefined(
        dir,
        ["diff", "--name-only", "--diff-filter=U"],
        env,
      )) ?? "",
    );
    await gitOrUndefined(dir, ["rebase", "--abort"], env);
    if (conflicts.length === 0) throw error;
    return { conflicts };
  }
}

/** Pushes HEAD to `branch` on `remote`. */
export async function pushBranch(
  dir: string,
  remote: string,
  branch: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  await git(dir, ["push", "--quiet", remote, `HEAD:refs/heads/${branch}`], env);
}

/** Runs a Git command whose failure is an answer, such as an unset config key. */
async function gitOrUndefined(
  dir: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
): Promise<string | undefined> {
  try {
    const { stdout } = await execFileAsync("git", ["-C", dir, ...args], {
      env,
    });
    return stdout;
  } catch {
    return undefined;
  }
}

function lines(stdout: string): string[] {
  return stdout.split("\n").filter(Boolean);
}
