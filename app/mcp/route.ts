import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { publicResults, searchTool } from "@/lib/agent-search";
import { DYKKEPEDIA_ORIGIN } from "@/lib/club-sites";
import { searchTitles } from "@/lib/content/search-titles";
import { rateLimited } from "@/lib/guards";

// This endpoint only reads public titles. It never loads visitor or account state.
const handler = createMcpHandler(() => {
  const server = new McpServer({ name: "dykkepedia", version: "1.0.0" });
  server.registerTool(searchTool.name, {
    description: searchTool.description,
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    inputSchema: z.strictObject({ query: z.string().trim().min(2).max(60) }),
  }, async ({ query }) => {
    const result = publicResults(await searchTitles(query), DYKKEPEDIA_ORIGIN);
    return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
  });
  return server;
}, { maxRequestBodySize: 16_384 });

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin !== null && origin !== DYKKEPEDIA_ORIGIN) return new Response(null, { status: 403 });
  const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (rateLimited("mcp", address, 60, 60_000)) return new Response(null, { status: 429 });
  return handler.fetch(request);
}
