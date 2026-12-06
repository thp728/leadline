# The Opportunity is the unit of work

**Status:** accepted. Supersedes ADR-0001. Amended 6 Dec 2026: `won` became
`accepted` and `declined`, and the transitions are recorded.

ADR-0001 made a named person the unit of work, to fix v0's company row that
couldn't say who a follow-up was owed to. That answered the wrong question.
v1 was framed as a daily sales CRM, with a morning ritual, a follow-up ladder
and a kill criterion of 20 usable leads a week. The real job is a short list:
about 15 cold approaches and a few dozen applications over one job search.
At that volume, follow-up arithmetic isn't the hard part. Choosing which
companies deserve an approach is, then remembering where each one stands, then
writing a specific message. A founder email and an application to a listed
role at the same company are one story, and a person-shaped record splits
them, while an application has no person at all.

So Leadline's jobs are, in order: **choosing**, **remembering**, **writing**.
Its records are:

- **Company**: a permanent record of public facts, each with a source and a
  fetch date, plus the **Verdict**: `strong`, `maybe`, `no` or unjudged, with
  the date judged and one reason per **Criterion** in the user's Profile
  (ADR-0003). `unknown` is a valid reason, since pay is rarely public before a
  conversation. Re-judging overwrites the Verdict; the data repo's history
  keeps the old one. A judged Company with no Opportunity is a candidate.
- **Person**: someone at a Company. Optional: an Opportunity can exist with no
  Person, as an application to a listed role does.
- **Opportunity**: opened when the user decides to pursue a Company. Opening it
  is the shortlisting. A Company has at most one open Opportunity at a time, so
  every command can address it by the Company's slug. A later search opens a
  new one on the same Company.
- **Move**: a dated event on an Opportunity: `message` (the user sent
  something; a follow-up is a later message), `reply`, `applied` (role and
  URL), `interview` (a round and its type), `offer`, `rejected` or `note`. A
  Move may name a Person and a channel, and carries text. A sent message keeps
  its text, so a follow-up can quote what was said.

An Opportunity's **Status**:

| Status | Means | Moves on when |
| --- | --- | --- |
| `open` | Decided to pursue; nothing sent | Any outgoing Move: a `message` or `applied` |
| `reached` | The user has acted; the ball is in their court | They reply |
| `talking` | They replied; no formal process yet | A screen, take-home or rounds start |
| `interviewing` | A formal process is running | An offer, or a no |
| `offer` | An offer in hand | The user accepts or declines |
| `parked` | Paused, with a return date | The date arrives |
| `accepted`, `declined`, `lost`, `withdrawn` | Closed: the user took the offer; the user turned it down; they said no or went silent; the user stopped | — |

Reaching `offer` is the win. `accepted` and `declined` record what the user did
with it.

The allowed transitions:

- Forward along `open → reached → talking → interviewing → offer`, skipping
  ahead allowed: an application can go straight from `reached` to
  `interviewing`.
- `open` through `interviewing` can also go to `parked`, `lost` or
  `withdrawn`. `offer` can go to `accepted`, `declined`, `lost` (the offer was
  rescinded) or `parked`; `declined` is how the user stops at that point.
- `parked` returns only to the Status it was parked from, or closes as that
  Status could.
- Closed Statuses never move. Pursuing the Company again opens a new
  Opportunity.
- Closing as `declined`, `lost` or `withdrawn` needs a reason.

Status is set explicitly and checked against the allowed transitions; it is
never derived from Moves, so a Move logged late or out of order can't move it.
No Status requires a particular Move: a small company with no application
process never needs `applied`. "Ghosted" is `lost` with the reason "no reply".

Each Opportunity carries one **Next action** with a date, such as "follow up
with the founder" or "finish the take-home", proposed by the agent and
confirmed by the user. It replaces the ladder. Each Opportunity also carries
**Links**, each a label and a URL or file path, so the user can point at prep
notes, a resume or anything kept outside Leadline without Leadline modelling
it.

## Considered options

- **Keep the person as the unit and add applications as a second record.**
  Two records for one story, and the question the user actually asks, "where
  am I with this company?", needs a join.
- **Two unrelated pipelines, outreach and applications.** The same split, made
  permanent.
- **Candidate and shortlisted as Opportunity Statuses.** They describe a
  judgment about the Company, not progress with it; the Verdict and opening an
  Opportunity already say both.
- **Status derived from Moves.** Automatic, but an agent logging late makes it
  wrong, and an explicit Status is one field to read.
- **Keep the ladder (+4, +7, then suggest ghosted).** At this volume one honest
  Next action covers follow-ups and everything the ladder can't, such as a
  take-home deadline.
- **A weighted fit score.** Five rough judgments made to look precise. A
  Verdict with reasons is enough to pick about 20.
- **Several open Opportunities per Company.** Brings back the ambiguity this
  record removes.

## Consequences

- ADR-0001's Lead, Attempt, ladder, morning buckets, brief and dossier are
  retired, with the v0-to-v2 migration. The existing code implements them until
  the v1 rebuild replaces it.
- The corpus already in `data/` was imported and never judged or contacted, so
  it is re-imported into the new data repo rather than migrated.
- "Who to write to" is a Person on the Company, chosen when the first Move
  names one.
