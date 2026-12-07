import { describe, expect, test } from "vitest";
import { fakeWeb, json, page } from "../../../examples/fake-web.ts";
import { probeWebsite } from "../probe.ts";

const SITE = "https://harbor.example";

describe("probeWebsite finds the board a page links", () => {
  const APIS = {
    greenhouse: [
      "https://boards-api.greenhouse.io/v1/boards/harbor/jobs",
      { jobs: [] },
    ],
    ashby: [
      "https://api.ashbyhq.com/posting-api/job-board/harbor",
      { jobs: [] },
    ],
    lever: ["https://api.lever.co/v0/postings/harbor?mode=json", []],
  } as const;

  test.each([
    [
      "a Greenhouse board",
      '<a href="https://job-boards.greenhouse.io/harbor">Jobs</a>',
      "greenhouse",
    ],
    [
      "a Greenhouse embed",
      '<script src="https://boards.greenhouse.io/embed/job_board/js?for=harbor"></script>',
      "greenhouse",
    ],
    [
      "an Ashby board",
      '<a href="https://jobs.ashbyhq.com/harbor">Jobs</a>',
      "ashby",
    ],
    [
      "a Lever board",
      '<a href="https://jobs.lever.co/harbor">Jobs</a>',
      "lever",
    ],
  ] as const)("%s", async (_case, html, ats) => {
    const [api, body] = APIS[ats];
    const web = fakeWeb({ [SITE]: page(html), [api]: json(body) });

    const result = await probeWebsite(SITE, { fetch: web.fetch });

    expect(result).toMatchObject({
      outcome: "found",
      board: { ats, boardId: "harbor", url: api, items: [] },
    });
  });

  test("reads the homepage, then /careers, then /jobs, stopping at the first board", async () => {
    const web = fakeWeb({
      [SITE]: page("<h1>Harbor</h1>"),
      [`${SITE}/careers`]: page('<a href="https://jobs.lever.co/harbor">x</a>'),
      "https://api.lever.co/v0/postings/harbor?mode=json": json([]),
    });

    await probeWebsite(`${SITE}/`, { fetch: web.fetch });

    expect(web.requested).toEqual([
      SITE,
      `${SITE}/careers`,
      "https://api.lever.co/v0/postings/harbor?mode=json",
    ]);
  });
});

describe("probeWebsite reads each board's roles", () => {
  test("Ashby", async () => {
    const web = fakeWeb({
      [SITE]: page('<a href="https://jobs.ashbyhq.com/harbor">Jobs</a>'),
      "https://api.ashbyhq.com/posting-api/job-board/harbor": json({
        jobs: [
          {
            title: "Product Engineer",
            location: "Remote",
            jobUrl: "https://jobs.ashbyhq.com/harbor/1",
          },
        ],
      }),
    });

    const result = await probeWebsite(SITE, { fetch: web.fetch });

    expect(result).toEqual({
      outcome: "found",
      board: {
        ats: "ashby",
        boardId: "harbor",
        foundOn: SITE,
        url: "https://api.ashbyhq.com/posting-api/job-board/harbor",
        items: [
          {
            title: "Product Engineer",
            location: "Remote",
            url: "https://jobs.ashbyhq.com/harbor/1",
          },
        ],
      },
      detail:
        "Read 1 role from the ashby board `harbor` linked on https://harbor.example.",
    });
  });

  test("Lever", async () => {
    const web = fakeWeb({
      [SITE]: page('<a href="https://jobs.lever.co/harbor">Jobs</a>'),
      "https://api.lever.co/v0/postings/harbor?mode=json": json([
        {
          text: "Founding Engineer",
          categories: { location: "Port Avalon" },
          hostedUrl: "https://jobs.lever.co/harbor/1",
        },
      ]),
    });

    const result = await probeWebsite(SITE, { fetch: web.fetch });

    expect(result).toMatchObject({
      board: {
        items: [
          {
            title: "Founding Engineer",
            location: "Port Avalon",
            url: "https://jobs.lever.co/harbor/1",
          },
        ],
      },
    });
  });

  test("an answer that isn't the board's job list is a failed probe", async () => {
    const web = fakeWeb({
      [SITE]: page('<a href="https://jobs.lever.co/harbor">Jobs</a>'),
      "https://api.lever.co/v0/postings/harbor?mode=json": json({ ok: false }),
    });

    const result = await probeWebsite(SITE, { fetch: web.fetch });

    expect(result).toEqual({
      outcome: "failed",
      detail:
        "Found the lever board `harbor` linked on https://harbor.example, but its API's answer isn't a lever job list.",
    });
  });
});
