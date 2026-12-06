# Leadline

A job-search pipeline that anyone can run on their own data, driven by agents:
it helps choose which companies to pursue, remembers where each one stands, and
supports writing to them. The human always sends.

## Language

**Company**:
An organization worth considering, as distinct from any person inside it. Holds
what is publicly knowable — headcount, funding stage, open roles, location —
each with a source and a date, plus the Verdict. Permanent: it outlives any one
search.
_Avoid_: Account, target, org, lead

**Person**:
Someone at a Company whom the user might write to. Optional: an Opportunity can
exist with nobody named.
_Avoid_: Lead, contact, prospect

**Verdict**:
The user's judgment of a Company's fit: `strong`, `maybe`, `no`, or not yet
judged. Carries the date judged and one reason per Criterion. A judged Company
with no Opportunity is a candidate.
_Avoid_: Score, rating, rank

**Criterion**:
One question from the Profile that a Verdict answers, such as whether the role
has real ownership. `unknown` is a valid answer.
_Avoid_: Filter, rule, weight

**Profile**:
The user's statement of what they are looking for: target roles, company size,
locations and Criteria. Lives in the Data repo and is the authority on it.
_Avoid_: Settings, preferences, config

**Opportunity**:
One pursuit of one Company, opened when the user decides to pursue it. Opening
it is the shortlisting. A Company has at most one open at a time.
_Avoid_: Lead, deal, application, pipeline item

**Status**:
Where an Opportunity stands — open, reached, talking, interviewing, offer,
parked, or closed as accepted, declined, lost or withdrawn. Reaching offer is
the win. Set explicitly, never inferred.
_Avoid_: Stage, state, phase

**Stage**:
How far along a Company is as a business — seed, Series A, profitable. A fact
about them, never something the user changes.
_Avoid_: Status, round

**Move**:
One dated thing that happened on an Opportunity: a message sent, a reply, an
application, an interview round, an offer, a rejection or a note. A follow-up is
a later message.
_Avoid_: Attempt, touch, event, interaction

**Next action**:
The one thing to do next on an Opportunity, with a date. Proposed by an agent,
confirmed by the user.
_Avoid_: Reminder, task, follow-up date, ladder

**Parked**:
An Opportunity paused with a date to come back. Not closed: "not now" is timed.
_Avoid_: Revisit, deferred, archived

**Link**:
A label plus a URL or file path on an Opportunity, pointing at something kept
outside Leadline, such as prep notes or the resume that was sent.
_Avoid_: Attachment, reference

**Data repo**:
The user's private Git repo holding their Profile and one file per Company.
Never the code repo.
_Avoid_: Database, corpus, store

**Example data repo**:
The made-up Data repo under `examples/` that tests, development and the public
demo run on.
_Avoid_: Mock, fixture, sample data

**Verified**:
A contact detail a human has confirmed reaches the person. Inference, pattern
guessing, and "it looks right" are not verification.
_Avoid_: Valid, found, scraped
