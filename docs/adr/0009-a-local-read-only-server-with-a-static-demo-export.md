# A local read-only server, with a static export for the demo

**Status:** accepted. Amends ADR-0005, which left open how the UI reads data.

The UI (ADR-0005) reads a Data repo through a local server that `leadline ui`
starts, the way Cairn's does (Cairn's ADR 0021). Each endpoint returns exactly
the document its CLI read command prints with `--json`, built by the same
domain functions, and a test checks the two are equal. The public demo is the
same server's read routes rendered to static files from the Example data repo.

- **Server**: Hono on `@hono/node-server`, bound to `127.0.0.1`, GET routes
  only. `hono/client` gives the UI a client typed from the route definitions,
  so there is no generated client to keep in step.
- **Access**: a page in the browser can rebind its hostname to loopback, so
  binding locally isn't enough. Every request needs a loopback `Host`, and a
  loopback `Origin` when it has one, and must belong to a session. `leadline ui`
  mints a token that lasts about a minute, and the server swaps it for a
  session cookie and redirects, so a link an agent posts in chat is safe to
  leave there. This is Cairn's model, for the same threat.
- **App factory**: the server is built by one function taking the Data repo and
  whether access checks apply. The local command always turns them on. Only the
  demo build turns them off, and it refuses any data folder but the Example
  data repo.
- **Demo**: `hono/ssg`'s `toSSG()` calls every GET route in-process and writes
  each response as a file next to the built UI. The UI's fetch layer reads those
  `.json` paths when built for the demo. GitHub Pages serves the result under
  the repo's sub-path.
- **Frontend**: Vite, React and TypeScript in `ui/`, its own pnpm workspace
  package, as Cairn's `ui/` is. Routing and data-fetching libraries are chosen
  in M2's design pass. The build output is placed inside the published package
  when it is packed and never committed.

## Considered options

- **A build-time snapshot only**, with `leadline ui` serving static files. One
  path, but every look at fresh data needs a rebuild, and it would differ from
  Cairn, the user's other agent-run tool.
- **`node:http` by hand.** Routing, sessions and static rendering would all be
  ours to write; Cairn rejected the same option.
- **Fastify or Express.** Heavier, with neither a typed client nor static
  rendering.
- **Next.js with a static export.** Its own server and router would compete with
  the API server.
- **Svelte or Solid.** A second frontend stack to hold across the user's
  projects.
- **Host checks without a session**, or a long-lived token in the URL. The first
  lets any local process read contacts and notes; the second leaves a reusable
  secret in chat transcripts.

## Consequences

- Anything new the UI shows lands first as a domain function and a CLI read
  command, so agents get it too.
- The privacy check covers the demo's output folder.
- The UI, server and demo are M2 work. M1 only keeps the read models pure, so
  the server can call them unchanged.
