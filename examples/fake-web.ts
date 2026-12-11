// A made-up web for tests: a `fetch` that answers from a table of URLs, so a
// probe or an import can be run end to end without touching the network.
//
//   const web = fakeWeb({ "https://northwind.example/careers": page("...") });
//   await run(["probe", "northwind-ai", ...], env, today, { fetch: web.fetch });

import type { Fetch } from "../src/sources/fetch.ts";

/** What a URL answers: a Response, or an Error to reject with, as a dropped connection does. */
export type Answer = Response | Error;

/** An HTML page that answers 200. */
export function page(html: string): Response {
  return new Response(html, { headers: { "content-type": "text/html" } });
}

/** A JSON body that answers 200, as a job board's API does. */
export function json(body: unknown): Response {
  return Response.json(body);
}

/**
 * A `fetch` over `answers`, keyed by URL. Any URL not in the table answers 404.
 * `requested` lists every URL fetched, in order.
 */
export function fakeWeb(answers: Readonly<Record<string, Answer>>): {
  fetch: Fetch;
  requested: string[];
} {
  const requested: string[] = [];
  const fetch = async (input: string | URL | Request): Promise<Response> => {
    const url = input instanceof Request ? input.url : String(input);
    requested.push(url);
    const answer = answers[url];
    if (answer instanceof Error) throw answer;
    // A Response body reads once, so each request gets its own copy.
    return answer ? answer.clone() : new Response("Not found", { status: 404 });
  };
  return { fetch, requested };
}
