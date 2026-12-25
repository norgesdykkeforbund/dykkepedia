// @vitest-environment node
import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it, vi } from "vitest";
import { config, proxy } from "@/proxy";

const request = (path: string, method = "GET", country: string | null = "NO") =>
  new NextRequest(`https://scuba-smoky.vercel.app${path}`, { method, headers: country ? { "x-vercel-ip-country": country } : {} });

/** The status the proxy gives, or "next" when it lets the request through. */
function answer(path: string, method = "GET", country: string | null = "NO") {
  const response = proxy(request(path, method, country));
  return response.headers.get("x-middleware-next") ? "next" : response.status;
}

describe("proxy", () => {
  it("requires the standalone proxy's country even when a Vercel header is present", () => {
    vi.stubEnv("DYKKEPEDIA_STANDALONE", "true");
    try {
      expect(answer("/api/pages", "POST", null)).toBe(403);
      expect(answer("/api/pages", "POST", "NO")).toBe(403);
      expect(answer("/wiki/Spring", "GET", null)).toBe("next");
      for (const country of ["NO", "sj", "SE", "NO,SE", ""]) {
        const write = request("/api/pages", "POST");
        write.headers.set("x-dykkepedia-country", country);
        expect(proxy(write).status).toBe(["NO", "sj"].includes(country) ? 200 : 403);
      }
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("lets everything through from Norway, Svalbard, and without the header (local development)", () => {
    for (const country of ["NO", "no", "SJ", null]) {
      expect(answer("/api/pages", "POST", country)).toBe("next");
      expect(answer("/ny", "GET", country)).toBe("next");
      expect(answer("/api/travel?to=Spring&lat=60&lon=5", "GET", country)).toBe("next");
    }
  });

  it("refuses changes from elsewhere, with an error the forms show", async () => {
    for (const [path, method] of [
      ["/api/pages", "POST"],
      ["/api/pages/Spring", "POST"],
      ["/api/pages/Spring/kommentarer", "DELETE"],
      ["/api/tilbakemelding", "POST"],
      ["/api/pages/Spring/stemmer", "PUT"],
    ]) {
      const response = proxy(request(path, method, "SE"));
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: "Dykkepedia kan bare endres fra Norge." });
    }
  });

  it("shows the pages for editing from elsewhere as a notice, with a way back", async () => {
    expect(answer("/ny", "GET", "SE")).toBe(403);
    expect(answer("/tilbakemelding", "GET", "US")).toBe(403);
    const response = proxy(request("/wiki/Spring/rediger", "GET", "DE"));
    expect(response.status).toBe(403);
    const html = await response.text();
    expect(html).toContain("Dykkepedia kan bare endres fra Norge.");
    expect(html).toContain('href="/wiki/Spring"');
  });

  it("lets reading through from elsewhere, but not the driving time, and lets the moderator in", () => {
    expect(answer("/api/sok?q=vrak", "GET", "SE")).toBe("next");
    expect(answer("/api/pages/Spring/kommentarer", "GET", "SE")).toBe("next");
    expect(answer("/api/conditions/Spring", "GET", "SE")).toBe("next");
    expect(answer("/api/travel?to=Spring&lat=60&lon=5", "GET", "SE")).toBe(403);
    expect(answer("/api/trafikk", "POST", "SE")).toBe("next");
    expect(answer("/api/moderering", "POST", "SE")).toBe("next");
    expect(answer("/wiki/Spring", "GET", "SE")).toBe("next");
  });

  it("matches the API, editing pages and wiki titles, leaving other reads alone", () => {
    const runs = (url: string) => unstable_doesMiddlewareMatch({ config, url });
    for (const url of ["/wiki/Spring", "/wiki/Spring.md", "/api/pages", "/api/pages/D%2FS_Olof/kommentarer", "/ny", "/tilbakemelding", "/wiki/Spring/rediger", "/wiki/D%2FS_Olof/rediger"]) expect(runs(url)).toBe(true);
    for (const url of ["/", "/wiki/Spring/historikk", "/oversikt", "/sok", "/media/images/a/a2/x.jpg", "/_next/image"]) expect(runs(url)).toBe(false);
  });

  it("rewrites a wiki page's Markdown address to the public API route, leaving the HTML page alone", () => {
    const rewritten = proxy(request("/wiki/Spring.md"));
    expect(rewritten.headers.get("x-middleware-rewrite")).toContain("/api/v1/pages/Spring/markdown");
    // The slug stays percent-encoded in the rewrite; the route decodes it once.
    const encoded = proxy(request("/wiki/D%2FS_Olof.md"));
    expect(encoded.headers.get("x-middleware-rewrite")).toContain("/api/v1/pages/D%2FS_Olof/markdown");
    expect(answer("/wiki/Spring", "GET")).toBe("next");
    expect(answer("/wiki/Spring/historikk", "GET")).toBe("next");
  });
});
