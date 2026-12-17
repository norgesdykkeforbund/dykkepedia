import { linkIndex } from "./index";
import { retiredProject, retiredResponse } from "./shortcuts";
import { historyFeed } from "./feed";
import { legacyHref } from "./links";

export async function legacyResponse(request: Request, parts: string[] = []) {
  const query = new URL(request.url).searchParams;
  const location = legacyHref(parts.join("/"), query);
  if (location && query.has("feed")) {
    const feed = await historyFeed(location, query.get("feed")!);
    if (feed) return feed;
  }
  if (!location) {
    const requested = parts.join("/") || query.get("title") || linkIndex().pages.get(Number(query.get("curid"))) || "";
    if (retiredProject(requested)) return retiredResponse();
    const message = query.has("oldid") || query.has("diff") ? "Denne versjonen finnes ikke i arkivet." : "Siden finnes ikke.";
    return new Response(`<!doctype html><html lang="nb"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Dykkepedia</title><p>${message}</p><a href="/sok">Søk i Dykkepedia</a></html>`, {
      status: 404, headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" },
    });
  }
  const temporary = location.includes("mangler=") || location === "/konto" || location.endsWith("/rediger");
  return new Response(null, { status: temporary ? 307 : 308, headers: { location } });
}
