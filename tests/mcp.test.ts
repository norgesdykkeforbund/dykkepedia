// @vitest-environment node
import { expect, it, vi } from "vitest";
import { POST } from "@/app/mcp/route";
import { DYKKEPEDIA_ORIGIN } from "@/lib/club-sites";
vi.mock("@/lib/revisions", () => ({
  latestRevisionId: async () => 0,
  savedPagesSince: async () => [],
}));

function call(method: string, params: object, origin?: string) {
  return POST(new Request("https://example.test/mcp", {
    method: "POST",
    headers: { accept: "application/json, text/event-stream", "content-type": "application/json", ...(origin && { origin }) },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  }));
}

async function messageOf(response: Response) {
  if (response.headers.get("content-type")?.startsWith("text/event-stream")) {
    const event = (await response.text()).split("\n").find(line => line.startsWith("data:"));
    return JSON.parse(event!.slice(5));
  }
  return response.json();
}

async function tool(name: string, code: string) {
  const response = await call("tools/call", { name, arguments: { code } });
  return (await messageOf(response)).result;
}

it("exposes two read-only tools and lets an agent inspect the API", async () => {
  const init = await call("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  expect((await messageOf(init)).result.serverInfo.name).toBe("dykkepedia");
  const list = await messageOf(await call("tools/list", {}));
  expect(list.result.tools).toMatchObject(["search", "execute"].map(name => ({ name, annotations: { readOnlyHint: true } })));
  const result = await tool("search", "async () => Object.keys(spec.paths)");
  expect(JSON.parse(result.content[0].text)).toEqual(["/pages", "/text", "/photos", "/nearby"]);
});

it("joins live page data, searchable text, distances and dated public pictures", async () => {
  const result = await tool("execute", `async () => {
    const [page] = await dykkepedia.request({path:"/pages",query:{kind:"wreck",q:"Spring"}});
    const query = {slug:page.slug};
    const [text] = dykkepedia.request({path:"/text",query});
    const photos = dykkepedia.request({path:"/photos",query});
    const nearby = dykkepedia.request({path:"/nearby",query:{lat:page.lat,lon:page.lon,radiusKm:1}});
    return [page.url, !!text.text, photos.length > 0, nearby[0].distanceKm];
  }`);
  expect(result.isError).toBeFalsy();
  expect(JSON.parse(result.content[0].text)).toEqual([DYKKEPEDIA_ORIGIN + "/wiki/Spring", true, true, 0]);
});

it("isolates calls and bounds guest execution and output", async () => {
  const result = await tool("search", "() => [typeof process,typeof require,typeof fetch,typeof dykkepedia]");
  expect(JSON.parse(result.content[0].text)).toEqual(Array(4).fill("undefined"));
  for (const code of ['() => "x".repeat(33000)', "() => { while (true) {} }", "() => new Promise(() => {})", "() => {"]) {
    expect((await tool("search", code)).isError).toBe(true);
  }
  expect((await tool("execute", '() => dykkepedia.request({method:"POST",path:"/pages"})')).isError).toBe(true);
});

it("rejects cross-origin and oversized requests", async () => {
  expect((await call("tools/list", {}, "https://other.invalid")).status).toBe(403);
  expect((await call("tools/list", { extra: "x".repeat(17000) })).status).toBe(413);
});
