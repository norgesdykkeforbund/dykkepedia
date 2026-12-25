// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

// The route reads the live page (imported content plus edits); the document
// below stands in for it. The serializer itself is exercised directly too.
vi.mock("@/lib/content/live", async () => {
  const { newDoc } = await import("@/lib/doc/page-doc");
  const doc = newDoc("wreck", "Spring");
  doc.fields.lat = 60.435542;
  doc.fields.lon = 5.052552;
  doc.fields.depth = { min: 0, max: 30, open: false, raw: "0–30 m" };
  doc.fields.access = { shore: true, boat: true, raw: "Land eller båt" };
  doc.fields.level = { levels: ["1", "2"], min: "1", raw: null, conflict: false };
  doc.sections.find((section) => section.key === "historie")!.blocks.push(
    { type: "heading", level: 2, text: "Skipet", id: "skipet" },
    { type: "paragraph", content: [{ t: "text", v: "D/S Spring ble bygget i 1900." }] },
  );
  return {
    getLivePage: async (slug: string) => {
      if (slug === "Spring") {
        return {
          page: { slug: "Spring", updatedAt: "2026-12-01T12:00:00.000Z" },
          entry: { region: { municipality: "Askøy", county: "Vestland", source: "geonorge" } },
          doc, revisionId: 1, imported: true,
        };
      }
      if (slug === "Gammel_Spring") return { redirect: "Spring" };
      if (slug === "Diskusjon:Spring") {
        return { page: { slug: "Diskusjon:Spring", updatedAt: null }, entry: null, doc, revisionId: null, imported: false, talk: { main: null } };
      }
      return null;
    },
  };
});

import { GET as markdownRoute } from "@/app/api/v1/pages/[slug]/markdown/route";
import { getRewrittenUrl, unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import nextConfig from "@/next.config";
import { newDoc } from "@/lib/doc/page-doc";
import { pageMarkdown } from "@/lib/doc/markdown";
import { canonicalOrigin } from "@/lib/publication";
import { resetPublicApiState } from "@/lib/public-api/limits";

const paramsOf = (slug: string) => Promise.resolve({ slug });
const request = (url: string) => new Request(url);

beforeEach(() => resetPublicApiState());

describe("the /wiki/<slug>.md address and the Link header (next.config.ts)", () => {
  const visit = (path: string) =>
    unstable_getResponseFromNextConfig({ url: `https://dykkepedia.com${path}`, nextConfig, headers: { host: "dykkepedia.com" } });

  it("rewrites a page's Markdown address to the public API route, and nothing else", async () => {
    expect(getRewrittenUrl(await visit("/wiki/Spring.md"))).toBe("https://dykkepedia.com/api/v1/pages/Spring/markdown");
    // The slug stays percent-encoded through the rewrite; the route decodes it once.
    expect(getRewrittenUrl(await visit("/wiki/D%2FS_Olof.md"))).toBe("https://dykkepedia.com/api/v1/pages/D%2FS_Olof/markdown");
    expect(getRewrittenUrl(await visit("/wiki/Spring"))).toBeNull();
    expect(getRewrittenUrl(await visit("/wiki/Spring/historikk"))).toBeNull();
  });

  it("advertises llms.txt with the canonical origin in the Link header on every response", async () => {
    const rules = await nextConfig.headers!();
    const sitewide = rules.find((rule) => rule.source === "/(.*)")!.headers;
    expect(sitewide.find((header) => header.key === "Link")!.value).toBe(`<${canonicalOrigin}/llms.txt>; rel="describedby"`);
  });
});

describe("GET /api/v1/pages/{slug}/markdown", () => {
  it("serves the page as Markdown with facts, body and source footer", async () => {
    const response = await markdownRoute(request("https://example.test/api/v1/pages/Spring/markdown"), { params: paramsOf("Spring") });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    const text = await response.text();
    expect(text).toContain("# Spring");
    expect(text).toContain("- Posisjon: 60.435542, 5.052552");
    expect(text).toContain("- Dybde: 0–30 m");
    expect(text).toContain("- Adkomst: Land eller båt");
    expect(text).toContain("- Nivå: Nivå 1, Nivå 2");
    expect(text).toContain("- Kommune: Askøy");
    expect(text).toContain("- Fylke: Vestland");
    // The named section takes level 2; the stored heading steps down under it.
    expect(text).toContain("## Historie");
    expect(text).toContain("### Skipet");
    expect(text).toContain("D/S Spring ble bygget i 1900.");
    expect(text).toContain("/wiki/Spring");
    expect(text).toContain("Sist endret: 2026-12-01T12:00:00.000Z");
    expect(text).toContain("CC BY-NC-SA 3.0");
  });

  it("redirects old spellings to the target's Markdown address, and 404s missing pages and discussions", async () => {
    const redirected = await markdownRoute(request("https://example.test/api/v1/pages/Gammel_Spring/markdown"), { params: paramsOf("Gammel_Spring") });
    expect(redirected.status).toBe(308);
    expect(redirected.headers.get("location")).toContain("/wiki/Spring.md");
    expect((await markdownRoute(request("https://example.test/api/v1/pages/Finnes_ikke/markdown"), { params: paramsOf("Finnes_ikke") })).status).toBe(404);
    expect((await markdownRoute(request("https://example.test/api/v1/pages/Diskusjon:Spring/markdown"), { params: paramsOf("Diskusjon:Spring") })).status).toBe(404);
  });
});

describe("pageMarkdown", () => {
  it("renders inline marks, absolute links, lists, tables, media and footnotes", () => {
    const doc = newDoc("dive_site", "Test_sted");
    const dykket = doc.sections.find((section) => section.key === "dykket")!;
    dykket.blocks.push(
      { type: "paragraph", content: [
        { t: "text", v: "Vrak *deler* og " },
        { t: "strong", c: [{ t: "text", v: "sterk" }] },
        { t: "text", v: " med " },
        { t: "em", c: [{ t: "text", v: "kursiv" }] },
        { t: "text", v: " og " },
        { t: "code", v: "kode" },
        { t: "text", v: " samt " },
        { t: "link", kind: "page", href: "Spring", c: [{ t: "text", v: "en annen side" }] },
        { t: "text", v: " og " },
        { t: "link", kind: "external", href: "https://example.com/kilde", c: [{ t: "text", v: "en kilde" }] },
        { t: "ref", n: 1 },
      ] },
      { type: "list", ordered: true, items: [
        { content: [{ t: "text", v: "Først" }], children: [
          { type: "list", ordered: false, items: [{ content: [{ t: "text", v: "Nestet" }], children: [] }] },
        ] },
        { content: [{ t: "text", v: "Så" }], children: [] },
      ] },
      { type: "table", rows: [
        [{ header: true, content: [{ t: "text", v: "Del" }] }, { header: true, content: [{ t: "text", v: "Dybde" }] }],
        [{ header: false, content: [{ t: "text", v: "Baug" }] }, { header: false, content: [{ t: "text", v: "24 m" }] }],
      ] },
      { type: "image", image: { file: "x.jpg", src: "images/a/a2/x.jpg", width: 800, height: 600, alt: "Vraket" }, float: "none", framed: false },
      { type: "youtube", id: "abc123" },
      { type: "pre", text: "linje 1\nlinje 2" },
      { type: "hr" },
    );
    doc.notes.push([{ t: "text", v: "Fotnoten." }]);

    const md = pageMarkdown(doc, { origin: "https://example.test", slug: "Test_sted", updatedAt: null, municipality: null, county: null });

    // Marks and escaped text.
    expect(md).toContain("Vrak \\*deler\\* og **sterk** med *kursiv* og `kode`");
    // Links are absolute so the document stands alone.
    expect(md).toContain("[en annen side](https://example.test/wiki/Spring)");
    expect(md).toContain("[en kilde](https://example.com/kilde)");
    // Lists, with the nested one indented.
    expect(md).toContain("1. Først\n  - Nestet\n2. Så");
    // Table with the header row first.
    expect(md).toContain("| Del | Dybde |\n| --- | --- |\n| Baug | 24 m |");
    // Media and blocks.
    expect(md).toContain("![Vraket](https://example.test/media/images/a/a2/x.jpg)");
    expect(md).toContain("https://youtu.be/abc123");
    expect(md).toContain("```\nlinje 1\nlinje 2\n```");
    expect(md).toContain("---");
    // Footnotes collect at the end.
    expect(md).toContain("[^1]");
    expect(md).toContain("## Fotnoter");
    expect(md).toContain("[^1]: Fotnoten.");
    // The footer carries source and licence even without an updated timestamp.
    expect(md).toContain("Kilde: https://example.test/wiki/Test_sted");
    expect(md).not.toContain("Sist endret:");
  });

  it("keeps an article's own heading levels, since its free body has no section title", () => {
    const doc = newDoc("article", "Artikkel");
    doc.sections[0]!.blocks.push({ type: "heading", level: 2, text: "Del en", id: "del-en" });
    const md = pageMarkdown(doc, { origin: "https://example.test", slug: "Artikkel", updatedAt: null, municipality: null, county: null });
    expect(md).toContain("# Artikkel");
    expect(md).toContain("## Del en");
    expect(md).not.toContain("### Del en");
  });
});
