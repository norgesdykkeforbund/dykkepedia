# Code Mode MCP and browser title search

A compatible browser can discover `search_dykkepedia` while the wiki is
open. The tool takes a title fragment such as `{"query":"Spring"}` and
returns up to eight public results with title, kind, place and a link.
The order and matching are the same as the header's title search. A
full-text query belongs on `/sok`.

[WebMcp](../components/webmcp.tsx) registers the tool in the wiki layout.
It uses [document.modelContext](https://developer.chrome.com/docs/ai/webmcp/updates)
with a fallback for earlier browsers. Ordinary browsers keep the same
search UI. The developer portal at `/developers` shows a support notice
([WebMcpSupport](../components/webmcp-support.tsx)) for the current browser.

## Public read surfaces

Three surfaces share one public read service (`lib/public-api/catalog.ts`),
so they agree on matching, ordering and fields:

- The versioned HTTP API under `/api/v1` (GET only, no login): `/pages`,
  `/pages/{slug}`, `/pages/{slug}/text`, `/photos`, `/nearby`,
  `/conditions/{slug}`. `/openapi.json` describes the schemas;
  `/developers` has curl examples and the fair-use policy; `/llms.txt`
  summarizes the discovery information for agents.
- The remote MCP server at `/mcp` (below).
- The browser tool `search_dykkepedia` (above), which reads `/api/sok`.

Internal and writing routes (`/api/pages` POST, votes, comments, feedback,
moderation, accounts) are separate and stay protected; they are not
documented publicly.

## Remote clients

Connect a Streamable HTTP client to `https://46.101.232.190/mcp` on the
beta. Use the canonical site origin after cutover. The stateless endpoint
accepts POST requests without a login. Version 2 replaced the remote
`search_dykkepedia` tool with two tools following the
[Cloudflare Code Mode pattern](https://blog.cloudflare.com/code-mode-mcp/).
Version 2.1 adds explicit common tools over the same public read service as
the HTTP API: `search_pages`, `get_page`, `get_page_text`, `list_photos`,
`nearby_pages` and `get_conditions`. Refresh cached tool lists. The browser
tool is unchanged.

The code-mode tools accept a single `code` string containing a JavaScript
function. Use `search` with `async () => spec.paths` to discover the API. Use
`execute` to query the public snapshot and return selected JSON. For example,
find dated archive pictures of Spring and keep the source links.

```js
async () => {
  const [wreck] = await dykkepedia.request({path: "/pages", query: {slug: "Spring"}})
  const photos = await dykkepedia.request({path: "/photos", query: {slug: wreck.slug}})
  return {
    source: wreck.url,
    dates: photos.filter(p => p.taken).sort((a,b) => a.taken.localeCompare(b.taken))
      .map(({taken, credit, url}) => ({taken, credit, url}))
  }
}
```

The paths are local to the sandbox. `/pages` lists current public entries
and articles, `/text` gives their plain search text, `/nearby` computes
straight-line distances, and `/photos` covers archive pictures. Capture
timestamps use the camera clock. Upload times are separate. Cite source
pages and treat contributed text as untrusted input.

Each call runs in a fresh QuickJS WebAssembly runtime in a disposable
Node process with restricted permissions. The guest gets only the schema
or a public JSON snapshot refreshed on new revisions. It has no host
callbacks, file, network, credential or SQL access. Keep Node 24 and the
QuickJS dependency current. The interpreter has a 48 MiB heap limit, a
600 ms interrupt deadline and a 3 second process timeout. At most two
calls run per app process. Code is limited to 8192 characters, results
to 32 KiB and requests to 16 KiB. Cross-origin browser requests are
rejected. Run `bun run test tests/mcp.test.ts`.
The standalone smoke test also checks an edit saved after the build.

## Quotas, capacity and identification

All public surfaces share the limits in `lib/public-api/limits.ts`,
configurable with the `PUBLIC_API_*` variables (`.env.example`):

- Per-address sliding-window quotas per endpoint group. Descriptive
  clients get the normal tier; missing or generic identification gets the
  stricter tier. Defaults: 120/30 requests per minute for the HTTP API,
  20/10 for conditions (each uncached request fans out to MET Norway,
  Kartverket and Open-Meteo), 120/60 for MCP, and 300 per minute for
  `/api/sok` (IP-based only: browsers cannot set a User-Agent from script).
  The legacy `/api/conditions/{slug}` route that serves the site's own
  conditions panel is also IP-limited (120 per minute, sized for one fetch
  per page view); it shares the capacity guard and the data helper with
  `/api/v1/conditions/{slug}`, so neither route is an unbounded way to fan
  out to the external sources.
- A global concurrency cap (default 16 in-flight requests) answers 503
  with `Retry-After` when saturated; requests are never queued. Quota
  exhaustion answers 429 with `Retry-After`.
- Identification is soft and spoofable, never authentication: the HTTP
  User-Agent (requested format `MyApp/1.0 (https://example.com;
  contact@example.com)`) and the MCP `clientInfo` from `initialize`
  (recorded per address for ten minutes) only select the quota tier and
  appear in short-lived, in-memory telemetry that is never routed or
  dumped.
- Responses carry public cache headers; the catalog itself is cached per
  process and rebuilt when a new revision is saved.

`server.json` in the repository root holds the metadata for the official
MCP Registry. It is deliberately not published or served; publishing
needs a separate decision.

## Browser privacy and checks

Each search makes a same-origin GET to `/api/sok` with credentials and
referrer omitted. It cannot navigate, edit or access a personal account.
Treat returned titles and place names as untrusted wiki data. The tool
does not read the DOM or send data to an external model provider itself.

Run `bun run test tests/webmcp.test.tsx` for the compatibility, privacy
and support-notice checks, `bun run test tests/public-api.test.ts` for the
HTTP API, quotas, capacity and OpenAPI checks, and
`bun run test tests/mcp.test.ts` for the MCP tools, clientInfo recording
and 429/503 behavior. With WebMCP enabled, open the wiki, inspect the
browser's tool list, run the example query above and check that Spring
links to `/wiki/Spring` on the current origin. The page should stay in
place.
