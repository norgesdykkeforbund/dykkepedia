import type { NextRequest } from "next/server";
import { getPage } from "@/lib/content/load";
import { createdSlug } from "@/lib/revisions";
import { readJson, sameOrigin } from "@/lib/guards";
import { publicPath } from "@/lib/traffic";
import { countView } from "@/lib/goatcounter";

export async function POST(request: NextRequest) {
  const skip = () => new Response(null, { status: 204 });
  const h = request.headers;
  if (!process.env.GOATCOUNTER_TOKEN || sameOrigin(request) || h.get("dnt") === "1" ||
      h.has("next-router-prefetch") || /prefetch/i.test(h.get("purpose") ?? "") ||
      /prefetch/i.test(h.get("sec-purpose") ?? "") ||
      /bot|spider|crawl|headless|preview|chatgpt-user|claude-user|perplexity-user/i.test(h.get("user-agent") ?? "")) return skip();
  const body = await readJson<{ path?: unknown; source?: unknown }>(request, 1500);
  const path = typeof body?.path === "string" && publicPath(body.path);
  if (!path) return skip();
  if (path.startsWith("/wiki/")) {
    const slug = path.slice(6);
    if (!getPage(slug) && await createdSlug(slug) !== slug) return skip();
  }
  await countView(path, typeof body?.source === "string" ? body.source : undefined).catch(() => {});
  return skip();
}
