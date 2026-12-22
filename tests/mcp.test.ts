// @vitest-environment node
import { expect, it, vi } from "vitest";
import { POST } from "@/app/mcp/route";
import { DYKKEPEDIA_ORIGIN } from "@/lib/club-sites";
import { searchTitles } from "@/lib/content/search-titles";

vi.mock("@/lib/content/search-titles", () => ({ searchTitles: vi.fn(async () => [
  { title: "D/S Afrika", slug: "D/S_Afrika", kind: "wreck", place: null, privateField: "omit" },
]) }));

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

it("initializes and exposes just public title search over stateless MCP", async () => {
  const init = await call("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  expect((await messageOf(init)).result.serverInfo.name).toBe("dykkepedia");
  const list = await call("tools/list", {});
  expect((await messageOf(list)).result.tools).toMatchObject([{ name: "search_dykkepedia", annotations: { readOnlyHint: true } }]);
  const response = await call("tools/call", { name: "search_dykkepedia", arguments: { query: " Afrika " } });
  const { result } = await messageOf(response);
  expect(searchTitles).toHaveBeenCalledWith("Afrika");
  expect(result.structuredContent.results).toEqual([{ title: "D/S Afrika", kind: "wreck", place: null, url: DYKKEPEDIA_ORIGIN + "/wiki/D%2FS_Afrika" }]);
  expect(JSON.parse(result.content[0].text)).toEqual(result.structuredContent);
});

it("refuses untrusted origins and invalid requests without querying the database", async () => {
  vi.mocked(searchTitles).mockClear();
  expect((await call("tools/list", {}, "https://other.invalid")).status).toBe(403);
  for (const query of ["x", " ".repeat(10), "x".repeat(61)]) {
    const response = await call("tools/call", { name: "search_dykkepedia", arguments: { query } });
    const message = await messageOf(response);
    expect(message.result?.isError || message.error).toBeTruthy();
  }
  expect((await call("tools/list", { extra: "x".repeat(17000) })).status).toBe(413);
  expect(searchTitles).not.toHaveBeenCalled();
});
