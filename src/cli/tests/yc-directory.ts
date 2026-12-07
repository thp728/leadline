// A made-up response from the YC directory mirror, in the shape v0's ycSource
// read (commit 3cea98e), and a fetch that serves it so no test reaches the
// network. Every company here is invented; checked against the Example data
// repo's Profile (5 to 150 people, Port Avalon or Remote):
//
//   lanternfish-labs, orbit-kettle   pass the filters and are new
//   northwind-ai, quill-labs         pass, and are already in the Example data repo
//   ironmill-freight                 too many people
//   faraway-systems                  outside the Profile's locations
//   quiet-harbor                     not hiring
export const YC_DIRECTORY = [
  {
    name: "Lanternfish Labs",
    slug: "lanternfish-labs",
    url: "https://www.ycombinator.com/companies/lanternfish-labs",
    website: "https://lanternfish.example",
    batch: "Fall 2026",
    team_size: 12,
    stage: "Early",
    all_locations: "Port Avalon; Westmarch",
    one_liner: "Inventory forecasts for harbour chandleries.",
    isHiring: true,
  },
  {
    name: "Orbit Kettle",
    slug: "orbit-kettle",
    website: "orbitkettle.example",
    batch: "Summer 2025",
    team_size: 40,
    stage: null,
    all_locations: "Remote",
    one_liner: "Scheduling for shared community kitchens.",
    isHiring: true,
  },
  {
    name: "Northwind AI",
    slug: "northwind-ai",
    url: "https://www.ycombinator.com/companies/northwind-ai",
    website: "https://www.northwind.example/",
    batch: "W26",
    team_size: 14,
    all_locations: "Port Avalon",
    one_liner: "Route planning for regional ferry operators.",
    isHiring: true,
  },
  {
    name: "Quill Labs",
    slug: "quill-labs",
    url: "https://www.ycombinator.com/companies/quill-labs",
    website: "quill.example",
    batch: "Spring 2025",
    team_size: 30,
    stage: "Seed",
    all_locations: "REMOTE",
    one_liner: "Contract review for small publishers.",
    isHiring: true,
  },
  {
    name: "Ironmill Freight",
    slug: "ironmill-freight",
    url: "https://www.ycombinator.com/companies/ironmill-freight",
    website: "ironmill.example",
    batch: "Summer 2026",
    team_size: 900,
    all_locations: "Port Avalon",
    one_liner: "Rail freight booking.",
    isHiring: true,
  },
  {
    name: "Faraway Systems",
    slug: "faraway-systems",
    url: "https://www.ycombinator.com/companies/faraway-systems",
    website: "faraway.example",
    batch: "Winter 2024",
    team_size: 20,
    all_locations: "Distant Reach",
    one_liner: "Telemetry for remote weather stations.",
    isHiring: true,
  },
  {
    name: "Quiet Harbor",
    slug: "quiet-harbor",
    url: "https://www.ycombinator.com/companies/quiet-harbor",
    website: "quietharbor.example",
    batch: "Fall 2023",
    team_size: 10,
    all_locations: "Remote",
    one_liner: "Noise maps for marinas.",
    isHiring: false,
  },
];

/** A fetch that answers every request with `body` and `status`, recording each URL asked for. */
export function fakeFetch(
  body: unknown = YC_DIRECTORY,
  status = 200,
): typeof globalThis.fetch & { readonly urls: string[] } {
  const urls: string[] = [];
  const fetch = async (input: string | URL | Request) => {
    urls.push(String(input instanceof Request ? input.url : input));
    return new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  };
  return Object.assign(fetch, { urls }) as typeof globalThis.fetch & {
    readonly urls: string[];
  };
}
