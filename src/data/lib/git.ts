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
