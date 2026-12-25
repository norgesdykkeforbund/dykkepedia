/**
 * Anyone may read Dykkepedia; only visitors in Norway may change it (owner,
 * 2026-12-06; before that the whole site answered only in Norway).
 *
 * Vercel sets `x-vercel-ip-country` on every request from the address it
 * sees; a visitor cannot set it themselves. Requests without the header
 * (local development) are let through. Standalone releases require a country
 * set by a trusted reverse proxy (lib/country.ts). `ALLOWED_COUNTRIES`
 * overrides the list, comma-separated ISO codes; SJ is Svalbard and Jan Mayen.
 *
 * From elsewhere:
 * - a request to the API that changes something (any method but GET and
 *   HEAD) gets 403 with an `error` the forms show;
 * - the pages for changing (`/ny`, `/wiki/…/rediger`, `/tilbakemelding`) get
 *   a short page that says so;
 * - `/api/travel` gets 403 too: it is the drive from the visitor's position
 *   to a place in Norway, asked of the public OSRM demo server, which is
 *   meant for light use.
 *
 * Administrators can log in and moderate from abroad. Account routes check
 * the country after parsing the action. Moderation requires an admin session.
 * Old article shortcuts are resolved before Next's static page cache, and a
 * wiki page's Markdown address (/wiki/<slug>.md, advertised as rel="alternate"
 * type="text/markdown") is rewritten to its public API route.
 */
import { NextResponse, type NextRequest } from "next/server";

import { replacement, retiredProject, retiredResponse } from "@/lib/legacy/shortcuts";
import { changesAllowed } from "@/lib/country";

/** The pages whose only use is to change something. */
const EDIT_PAGE = /^\/(ny|tilbakemelding|wiki\/[^/]+\/rediger)\/?$/;

const READ_METHODS = new Set(["GET", "HEAD"]);

function editPage(back: string) {
  return `<!DOCTYPE html>
<html lang="nb"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Dykkepedia</title>
<style>body{font-family:system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1.5rem;color:#06183d;line-height:1.6}h1{font-size:1.5rem}a{color:inherit}</style></head>
<body><h1>Dykkepedia kan bare endres fra Norge.</h1><p>Du kan lese sidene hvor som helst.</p><p lang="en">Dykkepedia can only be edited from Norway. You can read it from anywhere.</p><p><a href="${back}">Tilbake</a></p></body></html>`;
}

export function proxy(request: NextRequest) {
  const { pathname: path, searchParams } = request.nextUrl;
  if (READ_METHODS.has(request.method) && /^\/wiki\/[^/]+$/.test(path)) {
    // The page's Markdown version, advertised on the HTML page as
    // rel="alternate" type="text/markdown". The slug stays percent-encoded
    // in the rewrite; the route decodes it once, like the other /api/v1 routes.
    const markdown = /^\/wiki\/(.+)\.md$/.exec(path);
    if (markdown) {
      return NextResponse.rewrite(new URL(`/api/v1/pages/${markdown[1]}/markdown`, request.url));
    }
    // These parameters select a specific revision or action. Let the link
    // handler resolve both the title and the request in a single operation.
    if (["oldid", "diff", "curid", "action", "search"].some(key => searchParams.has(key))) return NextResponse.next();
    let title: string;
    try {
      title = decodeURIComponent(path.slice(6)).normalize();
    } catch {
      return NextResponse.next();
    }
    if (retiredProject(title)) return retiredResponse();
    const location = replacement(title);
    if (location) return NextResponse.redirect(new URL(location, request.url), 308);
  }
  if (changesAllowed(request)) return NextResponse.next();
  if (path === "/api/trafikk" || path === "/api/konto" || path.startsWith("/api/moderering")) return NextResponse.next();
  if (path.startsWith("/api/")) {
    if (READ_METHODS.has(request.method) && !path.startsWith("/api/travel")) return NextResponse.next();
    return NextResponse.json({ error: "Dykkepedia kan bare endres fra Norge." }, { status: 403, headers: { "cache-control": "no-store" } });
  }
  if (EDIT_PAGE.test(path)) {
    // Back to the page that was to be edited, or the front page.
    const back = path.endsWith("/rediger") || path.endsWith("/rediger/") ? path.replace(/\/rediger\/?$/, "") : "/";
    return new NextResponse(editPage(back), { status: 403, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*", "/ny", "/tilbakemelding", "/wiki/:slug", "/wiki/:slug/rediger"],
};
