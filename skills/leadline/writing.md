# Writing

The user writes and sends every message; you gather what makes it specific.
Done when the user has the facts, the person and the history in front of them.

## Gather

1. Run `leadline show <slug> --full`. It holds the facts with their sources
   and dates, the Verdict's reasons, the People, every Move with its text, the
   Links, and any earlier Opportunities on the same Company.
2. **The person.** Pick from the People `show` lists. When nobody fits, look
   for someone on a public page, such as the Company's team page, and on the
   user's word record them with the page as the source:

```sh
leadline person add <slug> --name "<name>" --role "<role>" --source <label> --source-url <url>
```

   `--handle <handle>` and `--email <email>` need `--source`. Record an email
   only when a page shows it; Leadline stores it unverified.
3. **The history.** Read the earlier Moves: the last message's text, so a
   follow-up builds on it rather than repeating it, and any reply. A Company
   with an earlier Opportunity has history worth knowing.
4. **The facts.** Pick the few that make the message specific to this
   Company, each with its source and fetch date. Name any fact that is old or
   unsourced as such.

Give the user these, grouped, with the person's id and the channel they'd
reach them on. A draft, when the user asks for one, is plain text for them to
edit and send from their own account.

## After the user sends

When the user says they sent it, record it with the text as sent:

```sh
leadline log <slug> message --person <id> --channel <channel> --text "<the text as sent>"
```

Then propose the Status (`reached`, if it was `open`) and a Next action, such
as a follow-up date, as [remembering.md](remembering.md) describes.
