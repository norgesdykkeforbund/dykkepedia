// @vitest-environment node
import { describe, expect, it } from "vitest";
import { getImportedDoc } from "@/lib/content/load";
import { sectionAliases } from "@/lib/content/section-aliases";
import { diffDocs } from "@/lib/doc/diff";
import { finishEditing, startEditing } from "@/lib/doc/edit-state";
import { orderedRevision } from "@/lib/content/imported-layout";
import { bodyKind, buildFromDoc, editorAnchors, fixedSections, newDoc } from "@/lib/doc/page-doc";
import { validateDoc } from "@/lib/doc/validate";
import { pageText } from "@/lib/search";
import { importDoc } from "../scripts/wiki/lib/import-doc";

const spring = getImportedDoc("Spring")!.doc;
const fixed = newDoc("wreck", "Spring");
const context = { resolvePage: () => null, uploads: new Map(), mediaPaths: new Set<string>(), archivePicture: () => null };

describe("Spring's free body", () => {
  it("preserves source order through editing, rendering, search and history while retaining wreck facts", () => {
    const { draft, initial } = startEditing(spring);
    const saved = finishEditing(spring, draft, (key) => initial.get(key));
    const { detail, entry } = buildFromDoc("Spring", saved, null);
    expect(entry?.kind).toBe("wreck");
    expect(detail.depth).toEqual(spring.fields.depth);
    expect(detail.facts).toEqual(spring.fields.facts);
    expect(detail.blocks.flatMap((b) => b.type === "heading" ? [b.text] : [])).toEqual([
      "Viktig", "Fiskebåten Spring", "Historie", "Historien av Skovheim", "Sjøforklaringen", "Bakgrunn", "Kjørerute",
      "Dykking", "Linker", "Video", "Notat om bilder", "Nivå", "Kart", "Referanser",
    ]);
    expect(pageText(saved).headings).toContain("fiskebaten spring");
    expect(diffDocs(saved, saved).textChanged).toBe(false);
    expect(sectionAliases(detail.kind, detail.blocks).get("dykking")).toContain("Dykking");
    expect(bodyKind(importDoc({ ...detail, slug: "Another" }))).toBe("article");
  });

  it("rejects a stale editor using the other outline instead of losing the text", () => {
    expect(() => validateDoc(fixed, { ...context, base: spring })).toThrow(/oppsett/);
    expect(() => validateDoc(spring, { ...context, base: fixed })).toThrow(/oppsett/);
  });
});

describe("ordered imports", () => {
  it("preserves an exact section move and the earlier fragment, declining a partial move", () => {
    const source = getImportedDoc("Helleneset")!.doc;
    const body = source.sections[0].blocks;
    const saved = newDoc(source.kind, source.title);
    saved.sections = structuredClone(fixedSections(source.kind, source.title, body, true));
    const from = saved.sections.find(s => s.key === "annet")!;
    const to = saved.sections.find(s => s.key === "kilder")!;
    const moved = from.blocks.pop()!;
    expect(from.blocks.pop()).toMatchObject({ type: "heading", text: "links" });
    to.blocks.push(moved);
    const reconciled = orderedRevision(saved, source);
    expect(bodyKind(reconciled)).toBe("article");
    const { draft, initial } = startEditing(reconciled);
    const rendered = buildFromDoc("Helleneset", finishEditing(reconciled, draft, key => initial.get(key)), null).detail.blocks;
    expect(rendered.filter(b => b.type !== "heading")).toEqual(body.filter(b => b.type !== "heading"));
    expect(sectionAliases(source.kind, rendered, body).get("lenker-og-kilder")).toContain("links");
    to.blocks.push({ type: "paragraph", content: [{ t: "text", v: "Ny tekst" }] });
    expect(orderedRevision(saved, source)).toBe(saved);
  });

  it("includes changes to qualifications in history even when the access type stays the same", () => {
    const newer = structuredClone(spring);
    newer.fields.access!.raw = "Fra land, parker ved kirken";
    expect(diffDocs(spring, newer).fields).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: "access", before: expect.stringContaining("privat område"), after: expect.stringContaining("parker ved kirken") }),
    ]));
  });
  it("keeps the Kippenes road closure and the Nor29 notice in the editable article", () => {
    const road = getImportedDoc("Kippenes")!.doc;
    const wreck = getImportedDoc("Nor29")!.doc;
    expect(road.sections[0].blocks[0]).toMatchObject({ type: "heading", text: expect.stringContaining("Veien er nå stengt") });
    expect(wreck.fields.imageCaption).toBeNull();
    expect(wreck.sections[0].blocks[0]).toMatchObject({ type: "paragraph", content: [{ t: "text", v: expect.stringContaining("forbudt å penetrere vraket") }] });
  });

  it("reconciles field and gallery edits by content, preserving revisions with changed prose", () => {
    const source = newDoc("wreck", "Testvrak");
    source.sections = [{ key: "tekst", blocks: [
      { type: "heading", level: 2, text: "Bilder", id: "bilder" },
      { type: "gallery", images: [{ file: "a" }, { file: "b" }] },
      { type: "heading", level: 2, text: "Historie", id: "historie" },
      { type: "paragraph", content: [{ t: "text", v: "Tekst" }] },
    ] }];
    const saved = newDoc("wreck", source.title);
    saved.sections = structuredClone(fixedSections(source.kind, source.title, source.sections[0].blocks, true));
    saved.fields.lat = 60;
    for (const section of saved.sections) for (const block of section.blocks) if (block.type === "gallery") block.images.reverse();
    const result = orderedRevision(saved, source);
    expect(result.fields.lat).toBe(60);
    expect(result.sections[0].blocks[1]).toEqual({ type: "gallery", images: [{ file: "b" }, { file: "a" }] });
    expect(bodyKind(saved)).toBe("wreck");
    for (const section of saved.sections) for (const block of section.blocks) if (block.type === "paragraph") block.content = [{ t: "text", v: "Endret" }];
    expect(orderedRevision(saved, source).sections[0].blocks.at(-1)).toMatchObject({ type: "paragraph", content: [{ t: "text", v: "Endret" }] });
    saved.sections[0].blocks.push({ type: "paragraph", content: [{ t: "text", v: "Ekstra" }] });
    expect(orderedRevision(saved, source)).toBe(saved);
  });

  it("keeps an inserted introduction and attaches unmarked sources under their heading", () => {
    const { detail } = buildFromDoc("Annet", newDoc("dive_site", "Annet"), null);
    detail.blocks = [
      { type: "gallery", images: [{ file: "a" }] },
      { type: "heading", level: 2, text: "Referanser", id: "referanser" },
      { type: "heading", level: 2, text: "Historie", id: "historie" },
      { type: "references", items: [[{ t: "text", v: "Kilde" }]] },
    ];
    const source = importDoc(detail);
    expect(source.sections[0].blocks.map(b => b.type)).toEqual(["gallery", "heading", "list", "heading"]);
    const saved = newDoc(source.kind, source.title);
    saved.sections = fixedSections(source.kind, source.title, source.sections[0].blocks, true);
    saved.sections[0].blocks.unshift({ type: "paragraph", content: [{ t: "text", v: "Intro" }] });
    expect(orderedRevision(saved, source).sections[0].blocks.map(b => b.type)).toEqual(["paragraph", "gallery", "heading", "list", "heading"]);
  });

  it("uses the same anchors across multiple fixed editor sections and the reader", () => {
    const doc = newDoc("wreck", "Test");
    for (const section of doc.sections.slice(0, 2)) {
      section.blocks.push({ type: "heading", level: 3, id: "", text: "Fakta" });
    }
    const anchors = Object.values(editorAnchors(doc)).flatMap(section => [section.title, ...section.headings]);
    const { blocks } = buildFromDoc("Test", doc, null).detail;
    expect(anchors).toEqual(blocks.flatMap(block => block.type === "heading" ? [block.id] : []));
    expect(anchors).not.toContain("fakta");
  });

  it("keeps repeated and numbered MediaWiki headings distinct from interface anchors", () => {
    const doc = newDoc("article", "Eksempel");
    doc.sections[0].blocks = ["Bilder", "Bilder", "Bilder 2"].map(text => ({ type: "heading", level: 2, id: "", text }));
    const { blocks } = buildFromDoc("Eksempel", doc, null).detail;
    const ids = blocks.flatMap(b => b.type === "heading" ? [b.id] : []);
    expect(editorAnchors(doc).tekst.headings).toEqual(ids);
    expect(new Set(ids).size).toBe(3);
    expect(ids).not.toContain("bilder");
    expect(sectionAliases("article", blocks).get(ids[1])).toContain("Bilder_2");
  });
});
