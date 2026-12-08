# Setup

Install Leadline, create the Data repo, fill in the Profile with the user, and
share the Data repo between machines. Each section ends when its check passes.

## Install

Leadline needs Node 24 or later, pnpm, and Git with `user.name` and
`user.email` set, since every write commits as the user. It installs from a
clone of the Leadline repo; the steps are in its README, under "Install from a
clone": https://github.com/thp728/leadline#install-from-a-clone

Installing changes the user's machine, so show the user the steps and run them
on their yes. Done when `leadline --version` prints a version.

## Create the Data repo

`leadline init` creates the Data repo at `~/.leadline`: a starting
`profile.toml`, an empty `companies/` folder and a first commit.
`leadline init --data-dir <path>` creates it elsewhere.

Every command looks for the Data repo in this order, and the first one set
wins:

1. `--data-dir <path>` on the command line, before or after the command.
2. The `LEADLINE_DATA_DIR` environment variable.
3. `data_dir = "<path>"` in `$XDG_CONFIG_HOME/leadline/config.toml`, or
   `~/.config/leadline/config.toml`.
4. `~/.leadline`.

A setting that points at a missing folder, or at a folder that isn't a Data
repo, is an error naming that setting; Leadline never falls back to the next
one. For a Data repo outside `~/.leadline`, set `data_dir` in the machine
config so every command finds it. Running `leadline init` again on a Data
repo changes nothing.

Done when `leadline` prints `due` or "Nothing is due today." instead of a
missing Data repo.

## The Profile

`profile.toml` says what the user is looking for, and `init` writes it full of
placeholders with comments explaining each field:

- `roles`: the job titles they target.
- `size`: the company headcount range, `{ min, max }`.
- `locations`: places they can work, or `"Remote"`. `leadline import yc` keeps
  Companies whose team size falls in `size` and whose location names one of
  these.
- `[[criteria]]`: the questions a Verdict answers, each with an `id`
  (lowercase letters, digits and dashes) and a `question`. Every Verdict gives
  one reason per id, so keep an id unchanged once Verdicts use it.

Fill it in with the user, in their words: ask for each field rather than
supplying one. Then commit the edit, since `leadline sync` refuses to run over
uncommitted changes:

```sh
git -C <data-repo> commit -m "profile: describe the search" profile.toml
```

Done when no placeholder is left and `leadline list` runs without an error.

## A remote, and `sync`

The Data repo holds the user's contacts and judgments, so its remote is a
private repository the user creates on their own Git host. Add it with
`git -C <data-repo> remote add origin <url>`.

`leadline sync` pulls with a rebase, then pushes. Offer it at the start and end
of a session when the user works from more than one machine. When it stops, its
`error` and `help[]` say why and what to run: no remote yet, uncommitted
changes, no branch checked out, or the same Company changed on both machines,
which the user resolves by hand with Git.

Done when `leadline sync` reports "already in sync" or what it pulled and
pushed.
