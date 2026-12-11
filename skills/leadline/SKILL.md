---
name: leadline
description: Job search run through the `leadline` CLI and the user's own Data repo. Use when the user mentions Leadline or their job search, weighs or pursues a Company, asks what's due, reports a message, reply, application or interview, or is writing to someone at a Company.
---

# Leadline

Leadline tracks one user's job search in their **Data repo**, a private Git
repo of a `profile.toml` and one file per Company. You run the `leadline` CLI
on the user's behalf. The user approves every judgment and sends every
message. The capitalized terms are defined in the glossary: https://github.com/thp728/leadline/blob/main/GLOSSARY.md

## Start of every session

1. Run `leadline --version`. When the shell can't find `leadline`, Leadline
   isn't installed: follow [setup.md](setup.md).
2. Run `leadline`, the home view. It prints what's due today, or, when there is
   no Data repo yet, says how to create one, which [setup.md](setup.md) covers.
3. Read the topic file for the task before running its commands:

| The task | Read |
| --- | --- |
| Installing, creating the Data repo, the Profile, a Git remote, `sync` | [setup.md](setup.md) |
| Finding Companies, probing them, judging them, deciding which to pursue | [choosing.md](choosing.md) |
| What's due, recording what happened, Status, Next action, Links | [remembering.md](remembering.md) |
| A message the user is writing to someone at a Company | [writing.md](writing.md) |

## Approval

The user decides; you propose. Show the exact command line, wait for the
user's yes, then run it:

- Every Verdict: `leadline judge <slug> --verdict <verdict> --reason <criterion>=<text>`.
- Every Status change: `leadline status <slug> <status>`.
- Every Next action: `leadline next <slug> <action> --date <YYYY-MM-DD>`.

Reads (`leadline`, `leadline list`, `leadline show <slug>`, `--help`) and the
commands that gather public facts (`leadline add <name> --website <url>`,
`leadline import yc`, `leadline probe <slug>`) need no approval. The rest
(`leadline init`, `leadline open <slug>`, `leadline log <slug> <kind>`,
`leadline person add <slug> --name <name>`, `leadline link <slug> --label <label> --url <url-or-path>`
and `leadline sync`) run when the user asked for them or told you what
happened.

## Humans send

Leadline records; the user writes and sends, from their own accounts. No
command sends anything, and the work stays inside the CLI: no email, no
LinkedIn automation, no message sent on the user's behalf. A draft you write
on request is the user's text to edit and send themselves.

## Facts

- **The Profile is the authority** on what the user wants: their roles,
  company size, locations and Criteria live in `profile.toml`. Read every user
  specific from the Data repo, and ask the user for anything it lacks.
- **Every fact has a source and a fetch date.** Record where a Company or
  Person came from with `--source <label>` and `--source-url <url>`.
- **An inferred email is never Verified.** Record only an address a source
  shows. Leadline stores every email unverified; only the user confirming it
  reaches the person makes it Verified.
- **Write through the CLI**, so each write is validated and committed. Read
  `companies/<slug>.json` freely; change it only through a command.

## Reading the CLI

- Output is TOON; add `--json` when you parse it. A list reports its total, such as "12 of 40".
- Every output ends with `help[]`: concrete next commands. Follow them.
- An error prints on stdout as `error:` with `help[]`. Exit 1 is a refused
  command; exit 2 is a line the CLI can't parse, such as an unknown command
  or flag or a flag given twice, so add `--help` to the command to see what
  it takes.
- Writes are idempotent: "nothing changed" means it already applied.
- An Opportunity is addressed by its Company's slug, such as `leadline show <slug>`.
- Every command takes `--data-dir <path>`, `--json` and `--help`, before or
  after the command; a command's own flags go after it. Without
  `--data-dir`, Leadline finds the Data repo as [setup.md](setup.md) describes.
