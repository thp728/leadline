# Remembering

The remembering loop: see what's due, record each Move the user reports, then
propose the Status and Next action that follow. Every Status change and every
Next action waits for the user's yes.

Dates are `YYYY-MM-DD` in the user's local day. Work a relative date ("next
Tuesday") out from today, and say the date you chose.

## What's due

`leadline`, the home view, lists in `due` every Next action due today or
earlier, with how many days overdue, and every parked Opportunity whose return
date has arrived. Go through them with the user, using `leadline show <slug>`
for each one's timeline.

`leadline list --status talking` lists the Opportunities at one Status.

## Record a Move

A Move is one dated thing that happened. Run `leadline log` when the user tells
you something happened; a message only drafted or planned isn't a Move yet.
`log` needs an open Opportunity, so `leadline open <slug>` comes first.

| Kind | What happened | Its flags |
| --- | --- | --- |
| `message` | The user sent a message; a follow-up is a later one | `--person`, `--channel`, `--text` |
| `reply` | Someone at the Company replied | `--person`, `--channel`, `--text` |
| `applied` | The user applied to a listed role | `--role` (required), `--url` |
| `interview` | An interview round | `--round` (required), `--interview-type` |
| `offer` | An offer arrived | `--text` |
| `rejected` | The Company said no | `--text` |
| `note` | Anything else worth keeping | `--text` |

`--person <id>` takes the id `leadline show <slug>` prints for a Person.
`--channel` is `email`, `linkedin`, `x`, `phone` or `other`. `--date` is the day
it happened, today by default. Keep a sent message's text whole in `--text`, so
a later follow-up can build on it.

```sh
leadline log <slug> message --person <id> --channel email --text "<the text as sent>"
leadline log <slug> applied --role "<role>" --url <url> --date <YYYY-MM-DD>
leadline log <slug> interview --round 2 --interview-type <type>
```

Logging a Move leaves the Status as it was. When the output's `help[]` names a
likely Status, propose it to the user.

## Status

An Opportunity is `open`, `reached`, `talking`, `interviewing`, `offer` or
`parked`, or closed as `accepted`, `declined`, `lost` or `withdrawn`. Reaching
`offer` is the win. Any message or application the user sent is enough for
`reached`.

- `leadline status <slug> reached` moves it on. Skipping ahead along
  open, reached, talking, interviewing, offer is allowed.
- `leadline status <slug> parked --until <YYYY-MM-DD>` pauses it until a date,
  when it comes back as due. Parked is "not now", not closed.
- `leadline status <slug> lost --reason "<why>"` closes it. `declined`, `lost`
  and `withdrawn` need `--reason`.

A refused move names the Statuses allowed from where it stands. A closed
Opportunity never moves; `leadline open <slug>` starts a new one on the same
Company.

## Next action

Each Opportunity has at most one Next action: what to do next, and the day.
After each Move or Status change, propose one. On the user's yes:

```sh
leadline next <slug> "<action>" --date <YYYY-MM-DD>
```

Setting one replaces the last. `leadline next <slug> --clear` clears it.

## Links

A Link points at something kept outside Leadline, such as prep notes or the
resume the user sent: `leadline link <slug> --label "<label>" --url <url-or-path>`.
The user's own routines and notes live outside Leadline; a Link is how an
Opportunity points there.
