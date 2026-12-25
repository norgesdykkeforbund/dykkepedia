// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The catalog reads the real content/ files, as tests/mcp.test.ts does; the
// edits database is replaced so no local data/ file is needed.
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
  notes: { forecast: "Ikke tilgjengelig akkurat nå." },
};

vi.mock("@/lib/content/live", () => ({
  getLivePage: async (slug: string) =>
    slug === "Spring"
      ? { page: { slug: "Spring" }, entry: { lat: 60.435542, lon: 5.052552, tags: [] }, doc: {}, revisionId: null, imported: true }
      : null,
}));

vi.mock("@/lib/conditions", () => ({
  getConditions: async () => FIXED_CONDITIONS,
}));

vi.mock("@/lib/content/search-titles", () => ({
  searchTitles: async (q: string) => (q ? [{ slug: "Spring", title: "Spring", kind: "wreck", place: "Askøy, Vestland", lat: 60.435542, lon: 5.052552 }] : []),
}));

import { GET as listPagesRoute } from "@/app/api/v1/pages/route";
import { GET as getPageRoute } from "@/app/api/v1/pages/[slug]/route";
import { GET as getTextRoute } from "@/app/api/v1/pages/[slug]/text/route";
import { GET as photosRoute } from "@/app/api/v1/photos/route";
import { GET as nearbyRoute } from "@/app/api/v1/nearby/route";
import { GET as conditionsRoute } from "@/app/api/v1/conditions/[slug]/route";
import { GET as geoJsonRoute } from "@/app/data/dive-sites.geojson/route";
import { GET as dataDictionaryRoute } from "@/app/data/README.md/route";
import { GET as llmsRoute } from "@/app/llms.txt/route";
import { GET as legacyConditionsRoute } from "@/app/api/conditions/[slug]/route";
import { GET as sokRoute } from "@/app/api/sok/route";
import {
  getPageBySlug,
  getTextBySlug,
  listPages,
  listPhotos,
  nearbyPages,
  publicData,
  type PublicCatalog,
  type PublicPage,
} from "@/lib/public-api/catalog";
import { SITE_LICENCE } from "@/lib/licence";
import { identifyClientInfo, identifyUserAgent, recallMcpClient, rememberMcpClient, resetMcpClients } from "@/lib/public-api/identify";
import { handlePublicGet, json } from "@/lib/public-api/http";
import { activeRequests, rejectionTelemetry, resetPublicApiState } from "@/lib/public-api/limits";

const ENV_KEYS = [
  "PUBLIC_API_RPM_IDENTIFIED",
  "PUBLIC_API_RPM_ANONYMOUS",
  "PUBLIC_API_CONDITIONS_RPM_IDENTIFIED",
  "PUBLIC_API_CONDITIONS_RPM_ANONYMOUS",
  "PUBLIC_API_CONDITIONS_PANEL_RPM",
  "PUBLIC_API_MCP_RPM_IDENTIFIED",
  "PUBLIC_API_MCP_RPM_ANONYMOUS",
  "PUBLIC_API_EXPORT_RPM_IDENTIFIED",
  "PUBLIC_API_EXPORT_RPM_ANONYMOUS",
  "PUBLIC_API_CONCURRENCY",
  "PUBLIC_API_SOK_RPM",
] as const;

let savedEnv: Record<string, string | undefined> = {};

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map(key => [key, process.env[key]]));
  resetPublicApiState();
  resetMcpClients();
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

function request(url: string, headers: Record<string, string> = {}) {
  return new Request(url, { headers });
}

const paramsOf = (slug: string) => Promise.resolve({ slug });

/* Identification ----------------------------------------------------------- */

describe("identifyUserAgent", () => {
  it("classes a descriptive agent with contact details", () => {
    expect(identifyUserAgent("MyApp/1.0 (https://example.com; contact@example.com)")).toEqual({ class: "descriptive", label: "MyApp" });
  });

  it("classes generic and missing agents for the stricter tier", () => {
    expect(identifyUserAgent("curl/8.5.0").class).toBe("generic");
    expect(identifyUserAgent("Mozilla/5.0 (X11; Linux x86_64)").class).toBe("generic");
    expect(identifyUserAgent("MyApp/1.0").class).toBe("generic");
    expect(identifyUserAgent(null)).toEqual({ class: "missing", label: "-" });
    expect(identifyUserAgent("  ").class).toBe("missing");
  });
});

describe("MCP clientInfo", () => {
  it("classes clientInfo and remembers it per address", () => {
    expect(identifyClientInfo({ name: "test-client", version: "1.2.3" })).toEqual({ class: "descriptive", label: "test-client/1.2.3" });
    expect(identifyClientInfo({ name: "curl" }).class).toBe("generic");
    expect(identifyClientInfo(null).class).toBe("missing");
    expect(identifyClientInfo({}).class).toBe("missing");
    expect(recallMcpClient("10.0.0.9")).toBeNull();
    rememberMcpClient("10.0.0.9", { name: "test-client", version: "1.2.3" });
    expect(recallMcpClient("10.0.0.9")).toEqual({ class: "descriptive", label: "test-client/1.2.3" });
  });
});

/* Pure catalog queries ------------------------------------------------------ */

const page = (slug: string, kind: PublicPage["kind"], lat: number | null = null, lon: number | null = null): PublicPage => ({
  slug, title: slug, kind, url: `https://example.test/wiki/${slug}`, lat, lon,
  municipality: null, county: null, depth: null, access: null, level: null, tags: [], wreck: null, updated: null,
});

const catalog: PublicCatalog = {
  pages: [
    page("Spring", "wreck", 60.435542, 5.052552),
    page("Springvann", "dive_site", 60.5, 5.1),
    page("Om_nettstedet", "article"),
  ],
  text: [{ slug: "Spring", text: "Vraket Spring." }],
  photos: [
    { url: "https://example.test/media/a.jpg", slugs: ["Spring"], taken: null, uploaded: "2020-01-01", credit: "A" },
    { url: "https://example.test/media/b.jpg", slugs: ["Spring", "Springvann"], taken: "2019-05-01", uploaded: null, credit: null },
    { url: "https://example.test/media/c.jpg", slugs: [], taken: null, uploaded: null, credit: null },
  ],
};

describe("catalog queries", () => {
  it("filters pages by title substring, kind and slug, and paginates", () => {
    expect(listPages(catalog, { q: "spring", limit: 50, offset: 0 }).total).toBe(2);
    expect(listPages(catalog, { kind: "wreck", limit: 50, offset: 0 }).items.map(p => p.slug)).toEqual(["Spring"]);
    expect(listPages(catalog, { slug: "Springvann", limit: 50, offset: 0 }).total).toBe(1);
    const paged = listPages(catalog, { limit: 2, offset: 1 });
    expect(paged.items.map(p => p.slug)).toEqual(["Springvann", "Om_nettstedet"]);
    expect(paged.total).toBe(3);
    expect(listPages(catalog, { limit: 2, offset: 3 }).items).toEqual([]);
  });

  it("finds one page and its text by exact slug", () => {
    expect(getPageBySlug(catalog, "Spring")?.kind).toBe("wreck");
    expect(getPageBySlug(catalog, "spring")).toBeNull();
    expect(getTextBySlug(catalog, "Spring")).toEqual({ slug: "Spring", text: "Vraket Spring." });
    expect(getTextBySlug(catalog, "Ukjent")).toBeNull();
  });

  it("filters photos by linked slug and paginates", () => {
    const hit = listPhotos(catalog, { slug: "Spring", limit: 50, offset: 0 });
    expect(hit.total).toBe(2);
    expect(listPhotos(catalog, { limit: 2, offset: 0 }).items).toHaveLength(2);
    expect(listPhotos(catalog, { limit: 2, offset: 2 }).items).toHaveLength(1);
  });

  it("orders nearby pages by distance, within the radius, and bounds the result", () => {
    const near = nearbyPages(catalog, { lat: 60.435542, lon: 5.052552, radiusKm: 50, limit: 100 });
    expect(near.items.map(p => p.slug)).toEqual(["Spring", "Springvann"]);
    expect(near.items[0]!.distanceKm).toBe(0);
    expect(near.total).toBe(2);
    expect(nearbyPages(catalog, { lat: 60.435542, lon: 5.052552, radiusKm: 1, limit: 100 }).items.map(p => p.slug)).toEqual(["Spring"]);
    expect(nearbyPages(catalog, { lat: 60.435542, lon: 5.052552, radiusKm: 50, kind: "dive_site", limit: 100 }).items.map(p => p.slug)).toEqual(["Springvann"]);
    expect(nearbyPages(catalog, { lat: 60.435542, lon: 5.052552, radiusKm: 50, limit: 1 }).items).toHaveLength(1);
    // Articles without a position never appear.
    expect(near.items.some(p => p.slug === "Om_nettstedet")).toBe(false);
  });
});

/* HTTP routes over the real content ---------------------------------------- */

describe("GET /api/v1/pages", () => {
  it("lists pages with filtering and pagination", async () => {
    const response = await listPagesRoute(request("https://example.test/api/v1/pages?kind=wreck&q=Spring"));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.items[0].slug).toBe("Spring");
    expect(body.items[0].url).toContain("/wiki/Spring");
    expect(body.total).toBeGreaterThanOrEqual(1);
    expect(body.limit).toBe(50);
    expect(body.offset).toBe(0);
    expect(response.headers.get("cache-control")).toContain("public");
  });

  it("paginates and bounds the page size", async () => {
    const first = await (await listPagesRoute(request("https://example.test/api/v1/pages?limit=1"))).json();
    expect(first.items).toHaveLength(1);
    expect(first.total).toBeGreaterThan(1);
    const last = await (await listPagesRoute(request(`https://example.test/api/v1/pages?limit=1&offset=${first.total}`))).json();
    expect(last.items).toEqual([]);
    expect(last.total).toBe(first.total);
    for (const query of ["limit=0", "limit=101", "limit=abc", "offset=-1", "offset=1.5", `q=${"x".repeat(101)}`]) {
      expect((await listPagesRoute(request(`https://example.test/api/v1/pages?${query}`))).status).toBe(400);
    }
    expect((await listPagesRoute(request("https://example.test/api/v1/pages?kind=bogus"))).status).toBe(400);
  });
});

describe("GET /api/v1/pages/{slug} and /text", () => {
  it("returns one page and its text, and 404 for a missing slug", async () => {
    const response = await getPageRoute(request("https://example.test/api/v1/pages/Spring"), { params: paramsOf("Spring") });
    expect(response.status).toBe(200);
    expect((await response.json()).slug).toBe("Spring");
    const text = await getTextRoute(request("https://example.test/api/v1/pages/Spring/text"), { params: paramsOf("Spring") });
    expect(text.status).toBe(200);
    const body = await text.json();
    expect(body.slug).toBe("Spring");
    expect(body.text.length).toBeGreaterThan(0);
    expect((await getPageRoute(request("https://example.test/api/v1/pages/Finnes_ikke"), { params: paramsOf("Finnes_ikke") })).status).toBe(404);
    expect((await getTextRoute(request("https://example.test/api/v1/pages/Finnes_ikke/text"), { params: paramsOf("Finnes_ikke") })).status).toBe(404);
  });
});

describe("GET /api/v1/photos", () => {
  it("lists photos with a slug filter and pagination", async () => {
    const response = await photosRoute(request("https://example.test/api/v1/photos?slug=Spring&limit=5"));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.items.length).toBeGreaterThan(0);
    expect(body.items.length).toBeLessThanOrEqual(5);
    for (const photo of body.items) {
      expect(photo.slugs).toContain("Spring");
      expect(photo).toHaveProperty("url");
      expect(photo).toHaveProperty("taken");
      expect(photo).toHaveProperty("uploaded");
      expect(photo).toHaveProperty("credit");
    }
    const paged = await (await photosRoute(request("https://example.test/api/v1/photos?limit=2"))).json();
    expect(paged.items).toHaveLength(2);
    expect(paged.total).toBeGreaterThan(2);
    expect((await photosRoute(request("https://example.test/api/v1/photos?limit=0"))).status).toBe(400);
  });
});

describe("GET /api/v1/nearby", () => {
  it("returns pages ordered by distance and validates the query", async () => {
    const response = await nearbyRoute(request("https://example.test/api/v1/nearby?lat=60.435542&lon=5.052552&radiusKm=1"));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.items[0].slug).toBe("Spring");
    expect(body.items[0].distanceKm).toBe(0);
    const sorted = body.items.every((p: { distanceKm: number }, i: number, all: Array<{ distanceKm: number }>) => i === 0 || all[i - 1]!.distanceKm <= p.distanceKm);
    expect(sorted).toBe(true);
    for (const query of [
      "lon=5.05&radiusKm=1",
      "lat=60.4&radiusKm=1",
      "lat=60.4&lon=5.05",
      "lat=0&lon=0&radiusKm=1",
      "lat=91&lon=5.05&radiusKm=1",
      "lat=60.4&lon=5.05&radiusKm=0",
      "lat=60.4&lon=5.05&radiusKm=101",
      "lat=60.4&lon=5.05&radiusKm=abc",
      "lat=60.4&lon=5.05&radiusKm=1&limit=0",
      "lat=60.4&lon=5.05&radiusKm=1&limit=101",
    ]) {
      expect((await nearbyRoute(request(`https://example.test/api/v1/nearby?${query}`))).status).toBe(400);
    }
  });
});

describe("GET /api/v1/conditions/{slug}", () => {
  it("returns conditions for a place and 404 otherwise", async () => {
    const response = await conditionsRoute(request("https://example.test/api/v1/conditions/Spring"), { params: paramsOf("Spring") });
    expect(response.status).toBe(200);
    expect((await response.json()).generatedAt).toBe(FIXED_CONDITIONS.generatedAt);
    expect((await conditionsRoute(request("https://example.test/api/v1/conditions/Ukjent"), { params: paramsOf("Ukjent") })).status).toBe(404);
  });

  it("applies the stricter conditions quota", async () => {
    process.env.PUBLIC_API_CONDITIONS_RPM_ANONYMOUS = "1";
    const call = () => conditionsRoute(request("https://example.test/api/v1/conditions/Spring", { "x-forwarded-for": "10.1.1.1" }), { params: paramsOf("Spring") });
    expect((await call()).status).toBe(200);
    const limited = await call();
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
  });
});

describe("GET /data/dive-sites.geojson", () => {
  it("exports every positioned page as a GeoJSON point with the page fields as properties", async () => {
    const response = await geoJsonRoute(request("https://example.test/data/dive-sites.geojson"));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/geo+json; charset=utf-8");
    const collection = await response.json();
    expect(collection.type).toBe("FeatureCollection");
    expect(collection.features.length).toBeGreaterThan(0);
    const data = await publicData();
    const positioned = data.pages.filter((page) => page.lat !== null && page.lon !== null);
    expect(collection.features).toHaveLength(positioned.length);
    for (const feature of collection.features) {
      expect(feature.geometry.type).toBe("Point");
      const page = positioned.find((candidate) => candidate.slug === feature.properties.slug);
      expect(page).toBeTruthy();
      expect(feature.geometry.coordinates).toEqual([page!.lon, page!.lat]);
      // The position lives in the geometry, not repeated in the properties.
      expect(feature.properties).not.toHaveProperty("lat");
      expect(feature.properties).not.toHaveProperty("lon");
      expect(feature.properties.url).toBe(page!.url);
      expect(feature.properties).toHaveProperty("depth");
      expect(feature.properties).toHaveProperty("level");
      expect(feature.properties).toHaveProperty("updated");
    }
  });

  it("has its own quota, separate from the default group", async () => {
    process.env.PUBLIC_API_EXPORT_RPM_ANONYMOUS = "1";
    const call = () => geoJsonRoute(request("https://example.test/data/dive-sites.geojson", { "x-forwarded-for": "10.3.3.3" }));
    expect((await call()).status).toBe(200);
    const limited = await call();
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
    // The default group is untouched by the export quota.
    expect((await listPagesRoute(request("https://example.test/api/v1/pages?limit=1", { "x-forwarded-for": "10.3.3.3" }))).status).toBe(200);
  });
});

describe("the agent discovery documents", () => {
  it("serves /llms.txt as Markdown with the base URL and the data exports", async () => {
    const response = await llmsRoute();
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    const text = await response.text();
    expect(text).toContain("# Dykkepedia");
    expect(text).toContain("Base URL:");
    expect(text).toContain("/data/dive-sites.geojson");
    expect(text).toContain("/data/README.md");
    expect(text).toContain("/openapi.json");
    expect(text).toContain("/developers");
  });

  it("serves the data dictionary as Markdown describing fields, quotas and licence", async () => {
    const response = await dataDictionaryRoute();
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    const text = await response.text();
    expect(text).toContain("# Dykkepedia datakatalog");
    expect(text).toContain("Base URL:");
    for (const field of ["slug", "kind", "lat", "depth", "access", "level", "updated", "wreck"]) {
      expect(text).toContain(`\`${field}\``);
    }
    expect(text).toContain("Retry-After");
    expect(text).toContain(SITE_LICENCE.short);
  });
});

/* Quotas and capacity ------------------------------------------------------- */

describe("rate limiting", () => {
  it("answers 429 with Retry-After when the anonymous quota is used up", async () => {
    process.env.PUBLIC_API_RPM_ANONYMOUS = "2";
    process.env.PUBLIC_API_RPM_IDENTIFIED = "100";
    const call = () => listPagesRoute(request("https://example.test/api/v1/pages?limit=1", { "user-agent": "curl/8.5.0", "x-forwarded-for": "10.2.2.2" }));
    expect((await call()).status).toBe(200);
    expect((await call()).status).toBe(200);
    const limited = await call();
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await limited.json()).error).toBeTruthy();
    // A descriptive agent has its own, higher tier from another address.
    const descriptive = () => listPagesRoute(request("https://example.test/api/v1/pages?limit=1", {
      "user-agent": "MyApp/1.0 (https://example.com; contact@example.com)", "x-forwarded-for": "10.2.2.3",
    }));
    expect((await descriptive()).status).toBe(200);
    expect((await descriptive()).status).toBe(200);
    expect((await descriptive()).status).toBe(200);
    // Missing User-Agent gets the stricter tier too.
    process.env.PUBLIC_API_RPM_ANONYMOUS = "1";
    const anonymous = () => listPagesRoute(request("https://example.test/api/v1/pages?limit=1", { "x-forwarded-for": "10.2.2.4" }));
    expect((await anonymous()).status).toBe(200);
    expect((await anonymous()).status).toBe(429);
    // Telemetry is recorded, short-lived and in memory only.
    expect(rejectionTelemetry().some(entry => entry.kind === "default")).toBe(true);
  });

  it("limits the WebMCP search endpoint by address", async () => {
    process.env.PUBLIC_API_SOK_RPM = "2";
    const call = () => sokRoute(request("https://example.test/api/sok?q=spring", { "x-forwarded-for": "10.3.3.3" }));
    expect((await call()).status).toBe(200);
    expect((await call()).status).toBe(200);
    const limited = await call();
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
  });
});

describe("global capacity", () => {
  it("answers 503 with Retry-After when saturated, without queueing", async () => {
    process.env.PUBLIC_API_CONCURRENCY = "1";
    process.env.PUBLIC_API_RPM_ANONYMOUS = "100";
    let release!: () => void;
    const blocker = new Promise<void>(resolve => { release = resolve; });
    const first = handlePublicGet(request("https://example.test/api/v1/pages", { "x-forwarded-for": "10.4.4.1" }), "default", async () => {
      await blocker;
      return json({ ok: true });
    });
    expect(activeRequests()).toBe(1);
    const second = await handlePublicGet(request("https://example.test/api/v1/pages", { "x-forwarded-for": "10.4.4.2" }), "default", async () => json({ ok: true }));
    expect(second.status).toBe(503);
    expect(second.headers.get("retry-after")).toBe("5");
    expect(rejectionTelemetry().some(entry => entry.kind === "capacity")).toBe(true);
    release();
    expect((await first).status).toBe(200);
    expect(activeRequests()).toBe(0);
  });
});

/* OpenAPI document ---------------------------------------------------------- */

describe("OpenAPI document", () => {
  it("describes every public route and matches the actual response shapes", async () => {
    const { openApiDocument } = await import("@/lib/public-api/openapi");
    const document = openApiDocument();
    expect(document.openapi).toBe("3.1.0");
    expect(Object.keys(document.paths).sort()).toEqual([
      "/api/v1/conditions/{slug}",
      "/api/v1/nearby",
      "/api/v1/pages",
      "/api/v1/pages/{slug}",
      "/api/v1/pages/{slug}/markdown",
      "/api/v1/pages/{slug}/text",
      "/api/v1/photos",
      "/data/dive-sites.geojson",
    ]);
    for (const path of Object.values(document.paths)) {
      expect(path.get.responses["429"]).toBeTruthy();
      expect(path.get.responses["503"]).toBeTruthy();
    }
    // The Page schema requires exactly the fields the route returns.
    const page = await (await getPageRoute(request("https://example.test/api/v1/pages/Spring"), { params: paramsOf("Spring") })).json();
    const required = document.components.schemas.Page.required;
    expect(Object.keys(page).sort()).toEqual([...required].sort());
    // The list envelope matches too.
    const list = await (await listPagesRoute(request("https://example.test/api/v1/pages?limit=1"))).json();
    expect(Object.keys(list).sort()).toEqual([...document.components.schemas.PageList.required].sort());
    const nearby = await (await nearbyRoute(request("https://example.test/api/v1/nearby?lat=60.435542&lon=5.052552&radiusKm=1"))).json();
    expect(Object.keys(nearby).sort()).toEqual([...document.components.schemas.NearbyList.required].sort());
    expect(Object.keys(nearby.items[0]).sort()).toEqual([...document.components.schemas.Page.required, "distanceKm"].sort());
    // Errors carry the documented shape.
    const missing = await getPageRoute(request("https://example.test/api/v1/pages/Finnes_ikke"), { params: paramsOf("Finnes_ikke") });
    expect(Object.keys(await missing.json())).toEqual(document.components.schemas.Error.required);
  });
});

/* The legacy conditions route (the site's own panel) ------------------------ */

describe("GET /api/conditions/{slug} (legacy panel route)", () => {
  it("still serves the panel and 404s for unknown places", async () => {
    const response = await legacyConditionsRoute(request("https://example.test/api/conditions/Spring"), { params: paramsOf("Spring") });
    expect(response.status).toBe(200);
    expect((await response.json()).generatedAt).toBe(FIXED_CONDITIONS.generatedAt);
    expect(response.headers.get("cache-control")).toContain("max-age=900");
    expect((await legacyConditionsRoute(request("https://example.test/api/conditions/Ukjent"), { params: paramsOf("Ukjent") })).status).toBe(404);
  });

  it("is limited by address, separately from the agent quota", async () => {
    // The strict agent quota does not hold reading to it…
    process.env.PUBLIC_API_CONDITIONS_RPM_ANONYMOUS = "1";
    process.env.PUBLIC_API_CONDITIONS_PANEL_RPM = "2";
    const call = () => legacyConditionsRoute(request("https://example.test/api/conditions/Spring", { "x-forwarded-for": "10.5.5.5" }), { params: paramsOf("Spring") });
    expect((await call()).status).toBe(200);
    expect((await call()).status).toBe(200);
    // …but the panel route has its own bound, with Retry-After.
    const limited = await call();
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
  });
});
