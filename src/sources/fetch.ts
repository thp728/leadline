// The one `fetch` type every source takes. A source falls back to the global
// `fetch` when it is given none, so the bin reaches the real network and tests
// pass a fake one through `run()`. Only `src/sources/` may call the global.

/** The `fetch` a source uses: the global one's type, so a fake can stand in for it. */
export type Fetch = typeof globalThis.fetch;
