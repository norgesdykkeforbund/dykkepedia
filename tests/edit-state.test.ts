import { describe, expect, it } from "vitest";
import { factHidden, factKey, finishEditing, newFactRowId, parseNumber, startEditing, videoFromUrl } from "@/lib/doc/edit-state";
import { newDoc } from "@/lib/doc/page-doc";

describe("parseNumber", () => {
  it("reads numbers as people type them", () => {
    expect(parseNumber("")).toBeNull();
    expect(parseNumber(" 12 ")).toBe(12);
    expect(parseNumber("12,5")).toBe(12.5);
    expect(parseNumber("-3.25")).toBe(-3.25);
    expect(parseNumber("1 200")).toBe(1200);
    expect(parseNumber("12 m")).toBeNaN();
    expect(parseNumber("ca. 10")).toBeNaN();
  });
});

describe("videoFromUrl", () => {
  it("knows YouTube and Vimeo addresses", () => {
    expect(videoFromUrl("https://youtu.be/HD69fg1OM1M")).toEqual({ type: "youtube", id: "HD69fg1OM1M" });
    expect(videoFromUrl("https://www.youtube.com/watch?v=HD69fg1OM1M&t=3")).toEqual({ type: "youtube", id: "HD69fg1OM1M" });
    expect(videoFromUrl("youtube.com/shorts/HD69fg1OM1M")).toEqual({ type: "youtube", id: "HD69fg1OM1M" });
    expect(videoFromUrl("https://vimeo.com/123456789")).toEqual({ type: "vimeo", id: "123456789" });
    expect(videoFromUrl("https://player.vimeo.com/video/123456789")).toEqual({ type: "vimeo", id: "123456789" });
    expect(videoFromUrl("https://sketchfab.com/3d-models/old-anchor-580a780d04d14f62a868fd355f1cf351")).toEqual({ type: "sketchfab", id: "580a780d04d14f62a868fd355f1cf351" });
    expect(videoFromUrl("sketchfab.com/models/580a780d04d14f62a868fd355f1cf351/embed?autostart=1")).toEqual({ type: "sketchfab", id: "580a780d04d14f62a868fd355f1cf351" });
  });
  it("refuses everything else", () => {
    expect(videoFromUrl("https://example.org/watch?v=HD69fg1OM1M")).toBeNull();
    expect(videoFromUrl("javascript:alert(1)")).toBeNull();
    expect(videoFromUrl("ikke en adresse")).toBeNull();
    expect(videoFromUrl("https://sketchfab.com/3d-models/old-anchor")).toBeNull();
    expect(videoFromUrl("https://sketchfab.com/3d-models/x-580a780d04d14f62a868fd355f1cf35")).toBeNull();
  });
});

describe("fact rows", () => {
  it("gives a new row a key the page shows", () => {
    expect(factKey("Lengde (m)", "wreck")).toBe("lengde");
    expect(factKey("Sikt", "dive_site")).toBe("sikt");
    // "parkering" is shown by the typed Parkering field, so a free row with that name gets its own key.
    expect(factHidden("parkering", "dive_site")).toBe(true);
    expect(factKey("Parkering", "dive_site")).toBe("egen parkering");
    expect(factHidden("dybde", "wreck")).toBe(false);
    expect(factHidden("dybde", "dive_site")).toBe(true);
  });
});

describe("startEditing and finishEditing", () => {
  it("give back an untouched page as it was", () => {
    const doc = newDoc("dive_site", "Testodden");
    const { draft, initial } = startEditing(doc);
    expect(finishEditing(doc, draft, (key) => initial.get(key))).toEqual(doc);
  });
});

describe("fact row ids", () => {
  it("are the same every time a page is opened, and unique when a key repeats", () => {
    const doc = newDoc("wreck", "Testvraket");
    doc.fields.facts = [
      { key: "type", label: "Type", value: [{ t: "text", v: "Lasteskip" }] },
      { key: "egen", label: "Egen", value: [{ t: "text", v: "a" }] },
      { key: "egen", label: "Egen", value: [{ t: "text", v: "b" }] },
    ];
    const first = startEditing(doc).draft.facts.map((fact) => fact.id);
    expect(first).toEqual(["k:type", "k:egen", "k:egen#2"]);
    expect(startEditing(doc).draft.facts.map((fact) => fact.id)).toEqual(first);
    const { draft, initial } = startEditing(doc);
    expect(finishEditing(doc, draft, (key) => initial.get(key))).toEqual(doc);
  });
  it("never collide for rows added while editing", () => {
    const ids = new Set(Array.from({ length: 50 }, () => newFactRowId()));
    expect(ids.size).toBe(50);
    expect([...ids].every((id) => id.startsWith("n:"))).toBe(true);
  });
});

describe("in-place editing", () => {
  it("merges edits on either side of the map in source order with their own footnotes", () => {
    const doc = newDoc("dive_site", "Teststed");
    doc.notes = [[{ t: "text", v: "A" }], [{ t: "text", v: "B" }]];
    doc.sections = [{ key: "tekst", blocks: [
      { type: "paragraph", content: [{ t: "text", v: "Intro" }, { t: "ref", n: 1 }] },
      { type: "heading", text: "Dykking", level: 2, id: "" },
      { type: "paragraph", content: [{ t: "text", v: "Tekst" }, { t: "ref", n: 2 }] },
    ] }];
    const { initial, draft } = startEditing(doc);
    expect(finishEditing(doc, draft, key => initial.get(key))).toEqual(doc);
    initial.get("section:lead")!.content![0].content![0].text = "Ny intro";
    initial.get("section:tekst")!.content![1].content![0].text = "Ny tekst";
    const saved = finishEditing(doc, draft, key => initial.get(key));
    expect(saved.notes).toEqual(doc.notes);
    expect(saved.sections).toHaveLength(1);
    expect(saved.sections[0].blocks).toEqual([
      { type: "paragraph", content: [{ t: "text", v: "Ny intro" }, { t: "ref", n: 1 }] },
      doc.sections[0].blocks[1],
      { type: "paragraph", content: [{ t: "text", v: "Ny tekst" }, { t: "ref", n: 2 }] },
    ]);
  });
});
