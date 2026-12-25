// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/mcp/route";
import { GET as conditionsRoute } from "@/app/api/v1/conditions/[slug]/route";
import { DYKKEPEDIA_ORIGIN } from "@/lib/club-sites";
import { recallMcpClient, resetMcpClients } from "@/lib/public-api/identify";
import { activeRequests, resetPublicApiState } from "@/lib/public-api/limits";

vi.mock("@/lib/revisions", () => ({
  latestRevisionId: async () => 0,
  savedPagesSince: async () => [],
}));

const FIXED_CONDITIONS = {
  generatedAt: "2026-01-01T00:00:00.000Z",
  forecast: null,
  ocean: null,
  tide: null,
  history: null,
  seaTemp: null,
  notes: {},
};

let releaseConditions: (() => void) | null = null;
let conditionsCalls = 0;

vi.mock("@/lib/public-api/conditions", () => ({
  conditionsForSlug: async (slug: string) => {
    conditionsCalls += 1;
    if (slug === "Block") await new Promise<void>(resolve => { releaseConditions = resolve; });
    return slug === "Spring" ? FIXED_CONDITIONS : null;
  },
}));

const ENV_KEYS = [
  "PUBLIC_API_MCP_RPM_IDENTIFIED",
  "PUBLIC_API_MCP_RPM_ANONYMOUS",
  "PUBLIC_API_CONDITIONS_RPM_IDENTIFIED",
  "PUBLIC_API_CONDITIONS_RPM_ANONYMOUS",
  "PUBLIC_API_CONCURRENCY",
] as const;
let savedEnv: Record<string, string | undefined> = {};

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map(key => [key, process.env[key]]));
  for (const key of ENV_KEYS) delete process.env[key];
  resetPublicApiState();
  resetMcpClients();
  releaseConditions = null;
  conditionsCalls = 0;
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

function call(method: string, params: object, headers: Record<string, string> = {}) {
  return POST(new Request("https://example.test/mcp", {
    method: "POST",
    headers: { accept: "application/json, text/event-stream", "content-type": "application/json", ...headers },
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

async function tool(name: string, args: object, headers: Record<string, string> = {}) {
  const response = await call("tools/call", { name, arguments: args }, headers);
  return (await messageOf(response)).result;
}

const INITIALIZE = { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } };

it("exposes the read-only tools and lets an agent inspect the API", async () => {
  const init = await call("initialize", INITIALIZE);
  expect((await messageOf(init)).result.serverInfo.name).toBe("dykkepedia");
  const list = await messageOf(await call("tools/list", {}));
  const names = list.result.tools.map((t: { name: string }) => t.name).sort();
  expect(names).toEqual([
    "execute", "get_conditions", "get_page", "get_page_text", "list_photos", "nearby_pages", "search", "search_pages",
  ]);
  for (const t of list.result.tools) expect(t.annotations.readOnlyHint).toBe(true);
  const result = await tool("search", { code: "async () => Object.keys(spec.paths)" });
  expect(JSON.parse(result.content[0].text)).toEqual(["/pages", "/text", "/photos", "/nearby"]);
});

it("answers the explicit tools from the same public catalog as the HTTP API", async () => {
  const found = await tool("search_pages", { q: "Spring", kind: "wreck" });
  expect(found.isError).toBeFalsy();
  const pages = JSON.parse(found.content[0].text);
  expect(pages.items[0].slug).toBe("Spring");
  expect(pages.items[0].url).toBe(DYKKEPEDIA_ORIGIN + "/wiki/Spring");

  const page = await tool("get_page", { slug: "Spring" });
  expect(JSON.parse(page.content[0].text).kind).toBe("wreck");
  expect((await tool("get_page", { slug: "Finnes_ikke" })).isError).toBe(true);

  const text = await tool("get_page_text", { slug: "Spring" });
  expect(JSON.parse(text.content[0].text).text.length).toBeGreaterThan(0);

  const photos = await tool("list_photos", { slug: "Spring", limit: 5 });
  const photoList = JSON.parse(photos.content[0].text);
  expect(photoList.items.length).toBeGreaterThan(0);
  expect(photoList.items[0].slugs).toContain("Spring");

  const nearby = await tool("nearby_pages", { lat: 60.435542, lon: 5.052552, radiusKm: 1 });
  const nearList = JSON.parse(nearby.content[0].text);
  expect(nearList.items[0].slug).toBe("Spring");
  expect(nearList.items[0].distanceKm).toBe(0);
  expect((await tool("nearby_pages", { lat: 0, lon: 0, radiusKm: 1 })).isError).toBe(true);

  const conditions = await tool("get_conditions", { slug: "Spring" });
  expect(JSON.parse(conditions.content[0].text).generatedAt).toBe(FIXED_CONDITIONS.generatedAt);
  expect((await tool("get_conditions", { slug: "Ukjent" })).isError).toBe(true);
});

it("joins live page data, searchable text, distances and dated public pictures in code mode", async () => {
  const result = await tool("execute", { code: `async () => {
    const [page] = await dykkepedia.request({path:"/pages",query:{kind:"wreck",q:"Spring"}});
    const query = {slug:page.slug};
    const [text] = dykkepedia.request({path:"/text",query});
    const photos = dykkepedia.request({path:"/photos",query});
    const nearby = dykkepedia.request({path:"/nearby",query:{lat:page.lat,lon:page.lon,radiusKm:1}});
    return [page.url, !!text.text, photos.length > 0, nearby[0].distanceKm];
  }` });
  expect(result.isError).toBeFalsy();
  expect(JSON.parse(result.content[0].text)).toEqual([DYKKEPEDIA_ORIGIN + "/wiki/Spring", true, true, 0]);
});

it("isolates calls and bounds guest execution and output", async () => {
  const result = await tool("search", { code: "() => [typeof process,typeof require,typeof fetch,typeof dykkepedia]" });
  expect(JSON.parse(result.content[0].text)).toEqual(Array(4).fill("undefined"));
  for (const code of ['() => "x".repeat(33000)', "() => { while (true) {} }", "() => new Promise(() => {})", "() => {"]) {
    expect((await tool("search", { code })).isError).toBe(true);
  }
  expect((await tool("execute", { code: '() => dykkepedia.request({method:"POST",path:"/pages"})' })).isError).toBe(true);
});

it("rejects cross-origin and oversized requests", async () => {
  expect((await call("tools/list", {}, { origin: "https://other.invalid" })).status).toBe(403);
  expect((await call("tools/list", { extra: "x".repeat(17000) })).status).toBe(413);
});

it("records clientInfo from initialize as soft identification", async () => {
  const headers = { "x-forwarded-for": "10.9.9.1" };
  expect(recallMcpClient("10.9.9.1")).toBeNull();
  await call("initialize", { ...INITIALIZE, clientInfo: { name: "test-client", version: "1.2.3" } }, headers);
  expect(recallMcpClient("10.9.9.1")).toEqual({ class: "descriptive", label: "test-client/1.2.3" });
});

it("gives identified MCP clients a higher quota and answers 429 with Retry-After", async () => {
  process.env.PUBLIC_API_MCP_RPM_ANONYMOUS = "2";
  process.env.PUBLIC_API_MCP_RPM_IDENTIFIED = "100";
  // Without initialize, the User-Agent tier applies: generic gets the strict quota.
  const anonymous = { "x-forwarded-for": "10.9.9.2", "user-agent": "curl/8.5.0" };
  expect((await call("tools/list", {}, anonymous)).status).toBe(200);
  expect((await call("tools/list", {}, anonymous)).status).toBe(200);
  const limited = await call("tools/list", {}, anonymous);
  expect(limited.status).toBe(429);
  expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
  // After initialize with a descriptive clientInfo, the higher tier applies.
  const identified = { "x-forwarded-for": "10.9.9.3" };
  await call("initialize", { ...INITIALIZE, clientInfo: { name: "test-client", version: "1.2.3" } }, identified);
  for (let i = 0; i < 5; i++) expect((await call("tools/list", {}, identified)).status).toBe(200);
});

it("answers 503 with Retry-After when global capacity is saturated", async () => {
  process.env.PUBLIC_API_CONCURRENCY = "1";
  const blocking = call("tools/call", { name: "get_conditions", arguments: { slug: "Block" } }, { "x-forwarded-for": "10.9.9.4" });
  for (let i = 0; i < 200 && activeRequests() === 0; i++) await new Promise(resolve => setTimeout(resolve, 5));
  expect(activeRequests()).toBe(1);
  const rejected = await call("tools/list", {}, { "x-forwarded-for": "10.9.9.5" });
  expect(rejected.status).toBe(503);
  expect(rejected.headers.get("retry-after")).toBe("5");
  releaseConditions!();
  expect((await blocking).status).toBe(200);
  expect(activeRequests()).toBe(0);
});

it("shares the stricter conditions quota with the HTTP API", async () => {
  process.env.PUBLIC_API_CONDITIONS_RPM_ANONYMOUS = "1";
  const headers = { "x-forwarded-for": "10.9.9.6", "user-agent": "curl/8.5.0" };
  const http = await conditionsRoute(new Request("https://example.test/api/v1/conditions/Spring", { headers }), {
    params: Promise.resolve({ slug: "Spring" }),
  });
  expect(http.status).toBe(200);
  const limited = await call("tools/call", { name: "get_conditions", arguments: { slug: "Spring" } }, headers);
  expect(limited.status).toBe(429);
  expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
  expect((await call("tools/list", {}, headers)).status).toBe(200);
});

it("rejects batches before identity, quota, or tool execution", async () => {
  process.env.PUBLIC_API_CONDITIONS_RPM_ANONYMOUS = "1";
  const headers = { "x-forwarded-for": "10.9.9.7", "user-agent": "curl/8.5.0" };
  const response = await POST(new Request("https://example.test/mcp", {
    method: "POST",
    headers: { accept: "application/json, text/event-stream", "content-type": "application/json", ...headers },
    body: JSON.stringify([
      { jsonrpc: "2.0", id: 1, method: "initialize", params: INITIALIZE },
      { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "get_conditions", arguments: { slug: "Spring" } } },
    ]),
  }));
  expect(response.status).toBe(400);
  expect(recallMcpClient("10.9.9.7")).toBeNull();
  expect(conditionsCalls).toBe(0);
  expect(activeRequests()).toBe(0);
  const http = await conditionsRoute(new Request("https://example.test/api/v1/conditions/Spring", { headers }), {
    params: Promise.resolve({ slug: "Spring" }),
  });
  expect(http.status).toBe(200);
  expect(conditionsCalls).toBe(1);
});
