# Code Mode MCP and browser title search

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
accepts POST requests without a login. Version 2 replaces the remote
`search_dykkepedia` tool with two tools following the
[Cloudflare Code Mode pattern](https://blog.cloudflare.com/code-mode-mcp/).
Refresh cached tool lists. The browser tool is unchanged.

Both tools accept a single `code` string containing a JavaScript function.
Use `search` with `async () => spec.paths` to discover the API. Use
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
to 32 KiB, requests to 16 KiB and 60 per minute per IP. Cross-origin
browser requests are rejected. Run `bun run test tests/mcp.test.ts`.
The standalone smoke test also checks an edit saved after the build.

## Browser privacy and checks

Each search makes a same-origin GET to `/api/sok` with credentials and
referrer omitted. It cannot navigate, edit or access a personal account.
Treat returned titles and place names as untrusted wiki data. The tool
does not read the DOM or send data to an external model provider itself.

Run `bun run test tests/webmcp.test.tsx` for the compatibility and privacy
checks. With WebMCP enabled, open the wiki, inspect the browser's tool list,
run the example query above and check that Spring links to `/wiki/Spring`
on the current origin. The page should stay in place.
