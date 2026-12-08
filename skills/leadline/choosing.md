# Choosing

The choosing loop: gather Companies, probe them for open roles, judge each one
against the Profile, and open an Opportunity on the ones the user decides to
pursue. Gathering and probing need no approval; every Verdict does.

## Gather Companies

- `leadline import yc` imports hiring Companies from the YC directory that
  pass the Profile's size and location filters, newest batch first, 40 at most.
  `leadline import yc --limit 20` changes the cap, and `leadline import yc --all`
  skips the filters and reads the whole directory. One run is one commit, and
  its output counts what it added, what was already present, what the filters
  dropped and what fell past the limit.
- `leadline add <name> --website <url> --source <label> --source-url <url>`
  adds one Company the user names or your research finds. Quote a name with
  spaces. The source defaults to `manual`; give the label and page whenever a
  page told you about it. `add` dedupes by domain, so adding a known Company
  records the new source and changes nothing else.

## Look at them

- `leadline list` lists every Company with its Verdict and Status.
  `leadline list --unjudged` shows the ones not yet judged, and
  `leadline list --verdict maybe` the ones with that Verdict.
- `leadline list --fields website,roles` adds columns: any Company field or
  fact name. An unknown one is refused with the names that exist.
- `leadline show <slug>` prints the Company: each fact with its source and
  date, open roles with those matching the Profile's roles marked, recent
  probes, the Verdict and its reasons, People, and the Opportunity.
  `leadline show <slug> --full` prints long text whole.

## Probe for open roles

`leadline probe <slug>` reads the Company's website for a job board and records
the open roles, with their source and fetch date. A probe that finds nothing,
or fails, is recorded too, with its `outcome` and `detail`.
`leadline probe --unjudged` probes every unjudged Company in one commit.

## Judge

A Verdict is `strong`, `maybe` or `no`, with one reason per Profile Criterion.

1. Read the Criteria in `profile.toml`: each has an `id` and a `question`.
2. Run `leadline show <slug>` and answer each question from its facts. Where
   the facts don't answer one, the reason is `unknown`.
3. Propose the Verdict and each reason to the user, naming the facts behind
   them. On their yes, run one `--reason` per Criterion id:

```sh
leadline judge <slug> --verdict strong --reason <criterion>=<text> --reason <criterion>=unknown
```

A missing Criterion id, or one the Profile lacks, is refused with the ids it
expects. Judging again replaces the Verdict; the Data repo's history keeps the
old one.

## Decide and open

`leadline list --verdict strong` shows the strong Companies to choose from. The
user decides which to pursue; on that decision, run `leadline open <slug>`. A
Company has one open Opportunity at a time, and one whose last Opportunity
closed can be opened again. From here, [remembering.md](remembering.md) tracks
it.
