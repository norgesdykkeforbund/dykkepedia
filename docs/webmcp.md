# Public title search with MCP and WebMCP

A compatible browser can discover `search_dykkepedia` while the wiki is
open. The tool takes a title fragment such as `{"query":"Spring"}` and
returns up to eight public results with title, kind, place and a link.
The order and matching are the same as the header's title search. A
full-text query belongs on `/sok`.

[WebMcp](../components/webmcp.tsx) registers the tool in the wiki layout.
It uses [document.modelContext](https://developer.chrome.com/docs/ai/webmcp/updates)
with a fallback for earlier browsers. Ordinary browsers keep the same
search UI.

## Remote clients

Connect a Streamable HTTP client to `https://46.101.232.190/mcp` on the
beta. Use the canonical site origin after cutover. The stateless endpoint
accepts POST requests without a login. It exposes the same read-only tool
for queries of 2–60 characters. It rejects cross-origin browser requests
and limits requests to 16 KiB and 60 per minute per IP, subject to the
reverse proxy's limits. Run `bun run test tests/mcp.test.ts` to check it.

## Browser privacy and checks

Each search makes a same-origin GET to `/api/sok` with credentials and
referrer omitted. It cannot navigate, edit or access a personal account.
Treat returned titles and place names as untrusted wiki data. The tool
does not read the DOM or send data to an external model provider itself.

Run `bun run test tests/webmcp.test.tsx` for the compatibility and privacy
checks. With WebMCP enabled, open the wiki, inspect the browser's tool list,
run the example query above and check that Spring links to `/wiki/Spring`
on the current origin. The page should stay in place.
