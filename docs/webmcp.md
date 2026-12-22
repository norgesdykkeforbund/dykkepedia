# Browser search with WebMCP

A compatible browser can discover `search_dykkepedia` while the wiki is
open. The tool takes a title fragment such as `{"query":"Spring"}` and
returns up to eight public results with title, kind, place and a link.
The order and matching are the same as the header's title search. A
full-text query belongs on `/sok`.

[WebMcp](../components/webmcp.tsx) registers the tool in the wiki layout.
It uses [document.modelContext](https://developer.chrome.com/docs/ai/webmcp/updates)
with a fallback for earlier browsers. Ordinary browsers keep the same
search UI. This integration needs a page in a browser. It does not
provide a remote MCP endpoint.

Each search makes a same-origin GET to `/api/sok` with credentials and
referrer omitted. It cannot navigate, edit or access a personal account.
Treat returned titles and place names as untrusted wiki data. The tool
does not read the DOM or send data to an external model provider itself.

Run `bun run test tests/webmcp.test.tsx` for the compatibility and privacy
checks. With WebMCP enabled, open the wiki, inspect the browser's tool list,
run the example query above and check that Spring links to `/wiki/Spring`
on the current origin. The page should stay in place.
