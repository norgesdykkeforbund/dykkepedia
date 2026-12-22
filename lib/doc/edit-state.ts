/**
 * What the page editor holds while someone edits, and how it becomes a page
 * document again. No React here, so the round-trip gate runs the very code
 * the editor saves with (`scripts/check-docs.ts`).
 *
 * Plain facts live in a `Draft`. Formatted text lives in Tiptap editors,
 * one per section and one per formatted fact, read through `json(key)`:
 *
 *   section:<key>   a section's text
 *   imageCaption    the picture's caption
 *   parking, notes  formatted facts
 *   fact:<id>       the value of a fact row ("k:<key>" for a stored row, "n:…" for a new one)
 *
 * A fact the editor does not show for a kind keeps its stored value, because
 * `json` falls back to the value the page was opened with.
 */
import type { JSONContent } from "@tiptap/core";
import { inlineText } from "@/lib/doc/model";
import type { Access, Contact, DepthRange, GasInfo, ImageInfo, LevelInfo, Tag, WreckFacts } from "@/lib/content/types";
import { type DocFields, type PageDoc, DOC_VERSION, bodyKind, SECTION_OUTLINES } from "@/lib/doc/page-doc";
import { NoteCollector, blocksToTiptap, inlineDoc, inlineFromDoc, tiptapToBlocks } from "@/lib/doc/tiptap";
import type { PageKind } from "@/lib/content/types";
import { DIVE_FIELDS, HANDLED_FIELDS, LOSS_FIELDS, SHOWN_ELSEWHERE, VESSEL_FIELDS, fieldLabel } from "@/lib/labels";

export type FactRow = { id: string; key: string; label: string };

export type Draft = {
  ndfLogo?: DocFields["ndfLogo"];
  lat: number | null;
  lon: number | null;
  /** The main picture: the page's, another from the archive, an upload, or none. */
  image: ImageInfo | null;
  level: LevelInfo | null;
  depth: DepthRange | null;
  access: Access | null;
  life: string[];
  wreck: WreckFacts | null;
  gas: GasInfo | null;
  contact: Contact | null;
  openingHours: Array<{ label: string; value: string }>;
  facts: FactRow[];
  tags: Tag[];
};

/** The same picture: the same stored path, or the same upload. */
function samePicture(a: ImageInfo, b: ImageInfo | null): boolean {
  if (!b) return false;
  return "upload" in a ? "upload" in b && a.upload === b.upload : "src" in b && a.src === b.src;
}

/** The draft and the editors' starting content for a stored page. */
export function startEditing(doc: PageDoc): { draft: Draft; initial: Map<string, JSONContent> } {
  const f = doc.fields;
  const initial = new Map<string, JSONContent>();
  // An imported place shows its introduction above the map. Keep the two
  // editors in those positions while persisting a single ordered body.
  for (const section of doc.sections) {
    const firstHeading = doc.kind !== "article" && section.key === "tekst" ? section.blocks.findIndex(block => block.type === "heading") : -1;
    if (firstHeading > 0) initial.set("section:lead", blocksToTiptap(section.blocks.slice(0, firstHeading), doc.notes));
    initial.set(`section:${section.key}`, blocksToTiptap(section.blocks.slice(Math.max(0, firstHeading)), doc.notes));
  }
  for (const key of ["imageCaption", "parking", "notes"] as const) initial.set(key, inlineDoc(f[key], doc.notes));
  const seen = new Map<string, number>();
  const facts = f.facts.map((fact): FactRow => {
    const id = factRowId(fact.key, seen);
    initial.set(`fact:${id}`, inlineDoc(fact.value, doc.notes));
    return { id, key: fact.key, label: fact.label };
  });
  return {
    draft: {
      ndfLogo: f.ndfLogo,
      lat: f.lat,
      lon: f.lon,
      image: f.image,
      level: f.level,
      depth: f.depth,
      access: f.access,
      life: f.life,
      wreck: f.wreck,
      gas: f.gas,
      contact: f.contact,
      openingHours: f.openingHours,
      facts,
      tags: f.tags,
    },
    initial,
  };
}

/** The document to send. Footnotes are collected from every editor and numbered afresh. */
export function finishEditing(base: PageDoc, draft: Draft, json: (key: string) => JSONContent | undefined): PageDoc {
  const notes = new NoteCollector();
  const inline = (key: string) => {
    const content = json(key);
    return content ? inlineFromDoc(content, notes) : null;
  };
  // A caption goes with its picture; one without a picture (a few imported pages) is kept.
  const imageCaption = draft.image || !base.fields.image ? inline("imageCaption") : null;
  // A picture chosen here is described by its caption, for screen readers and where the caption is not shown (the cards).
  const image =
    draft.image && !draft.image.alt && !samePicture(draft.image, base.fields.image) ? { ...draft.image, alt: inlineText(imageCaption ?? []).trim().slice(0, 300) } : draft.image;
  const fields: DocFields = {
    ...(draft.ndfLogo && { ndfLogo: draft.ndfLogo }),
    lat: draft.lat,
    lon: draft.lon,
    image,
    imageCaption,
    level: draft.level,
    depth: draft.depth,
    access: draft.access,
    parking: inline("parking"),
    notes: inline("notes"),
    life: draft.life,
    wreck: draft.wreck,
    gas: draft.gas,
    contact: draft.contact,
    openingHours: draft.openingHours,
    facts: draft.facts.map((fact) => ({ key: fact.key || factKey(fact.label, base.kind), label: fact.label, value: inline(`fact:${fact.id}`) ?? [] })),
    tags: draft.tags,
    categories: base.fields.categories,
    infoboxType: base.fields.infoboxType,
  };
  const sections = SECTION_OUTLINES[bodyKind(base)].map((def) => {
    const content = json(`section:${def.key}`);
    const lead = def.key === "tekst" && base.kind !== "article" ? json("section:lead") : undefined;
    const blocks = lead ? tiptapToBlocks(lead, notes) : [];
    if (content) blocks.push(...tiptapToBlocks(content, notes));
    return { key: def.key, blocks };
  });
  return { v: DOC_VERSION, kind: base.kind, title: base.title, fields, sections, notes: notes.notes };
}

/**
 * A stored fact row's id: its key, plus a count when a key repeats. The
 * same document gives the same ids on the server and in every browser, and
 * an id does not change when rows before it are added or removed, so a
 * shared editing session (docs/collaboration-plan.md, Phase 3) can address
 * a row by it. Rows added while editing get `newFactRowId()`.
 */
function factRowId(key: string, seen: Map<string, number>): string {
  const count = seen.get(key) ?? 0;
  seen.set(key, count + 1);
  return count === 0 ? `k:${key}` : `k:${key}#${count + 1}`;
}

/** An id for a row added while editing, unlike any stored row's. */
export function newFactRowId(): string {
  const random = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  return `n:${random}`;
}

/*
 * The fact rows. The page groups them by key into tables (Skipet, Forliset,
 * Dykket, Annet); some keys it shows elsewhere or not at all, because a
 * typed fact covers them (depth, parking, contact). The form shows only the
 * rows the tables show, and gives a new row a key the tables will show.
 */

/** True when the page does not show a fact row with this key in its tables. */
export function factHidden(key: string, kind: PageKind) {
  return HANDLED_FIELDS.has(key) || SHOWN_ELSEWHERE.has(key) || (kind !== "wreck" && key === "dybde");
}

/** Usual rows for a kind, offered when adding one. */
export function factSuggestions(kind: PageKind): Array<{ key: string; label: string }> {
  const keys: readonly string[] = kind === "wreck" ? [...VESSEL_FIELDS, ...LOSS_FIELDS, ...DIVE_FIELDS] : kind === "dive_site" ? DIVE_FIELDS : [];
  return [...new Set(keys)].filter((key) => !factHidden(key, kind)).map((key) => ({ key, label: fieldLabel(key, kind) }));
}

/** The key for a new row: a usual row's key when the label is one, otherwise the label. */
export function factKey(label: string, kind: PageKind): string {
  const wanted = label.trim().toLocaleLowerCase("nb-NO");
  const usual = factSuggestions(kind).find((item) => item.label.toLocaleLowerCase("nb-NO") === wanted);
  if (usual) return usual.key;
  return factHidden(wanted, kind) ? `egen ${wanted}` : wanted;
}

/** A number typed by a person: "12", "12,5", "-3.2"; null when empty, NaN when not a number. */
export function parseNumber(text: string): number | null {
  const value = text.trim().replace(/\s/g, "").replace(",", ".");
  if (value === "") return null;
  return /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : Number.NaN;
}

/** A YouTube or Vimeo address, or a Sketchfab model's → the block for it; null when it is none of them. */
export function videoFromUrl(text: string): { type: "youtube" | "vimeo" | "sketchfab"; id: string } | null {
  let url: URL;
  try {
    url = new URL(text.trim().replace(/^(?!https?:\/\/)/, "https://"));
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www\.|m\.)/, "");
  const youtube = /^[A-Za-z0-9_-]{6,20}$/;
  if (host === "youtu.be") {
    const id = url.pathname.slice(1).split("/")[0];
    return youtube.test(id) ? { type: "youtube", id } : null;
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const id = url.searchParams.get("v") ?? /^\/(?:embed|shorts|live)\/([^/?#]+)/.exec(url.pathname)?.[1] ?? "";
    return youtube.test(id) ? { type: "youtube", id } : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = /\/(\d{3,12})(?:$|[/?#])/.exec(url.pathname)?.[1];
    return id ? { type: "vimeo", id } : null;
  }
  // A model's page ("/3d-models/old-anchor-<id>") or its player ("/models/<id>/embed").
  if (host === "sketchfab.com") {
    const id = /[-/]([0-9a-f]{32})(?:$|\/)/.exec(url.pathname)?.[1];
    return id ? { type: "sketchfab", id } : null;
  }
  return null;
}
