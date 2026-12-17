// @vitest-environment node
import { describe, expect, it } from "vitest";
import { getImportedDoc } from "@/lib/content/load";
import { sectionAliases } from "@/lib/content/section-aliases";
import { diffDocs } from "@/lib/doc/diff";
import { finishEditing, startEditing } from "@/lib/doc/edit-state";
import { bodyKind, buildFromDoc, newDoc } from "@/lib/doc/page-doc";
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
    expect(sectionAliases("Spring", detail.blocks)?.get("dykking")).toContain("Dykking");
    expect(bodyKind(importDoc({ ...detail, slug: "Another" }))).toBe("wreck");
  });

  it("rejects a stale editor using the other outline instead of losing the text", () => {
    expect(() => validateDoc(fixed, { ...context, base: spring })).toThrow(/oppsett/);
    expect(() => validateDoc(spring, { ...context, base: fixed })).toThrow(/oppsett/);
  });
});
