/**
 * The round-trip gate for the editor, over every page in content/docs.json.
 *
 * 1. Stored document → the editor's own schema (each section and field as
 *    Tiptap JSON, checked, and through HTML as copy and paste does it) →
 *    document. The rendered page must say the same: every fact, block of
 *    text, heading and footnote.
 * 2. Opening the page in the editor and saving it unchanged must send and
 *    store the same document (lib/doc/edit-state.ts, lib/doc/validate.ts).
 *
 * (Until the wikitext importer was removed, gate 1 started from the pages
 * rendered from wikitext; the documents were checked against them then.)
 *
 *   bun run scripts/check-docs.ts            # summary
 *   bun run scripts/check-docs.ts --verbose  # every difference
 */
import { getSchema } from "@tiptap/core";
import { DOMParser as PMDOMParser, DOMSerializer, type Node as PMNode, type Schema } from "@tiptap/pm/model";
import { JSDOM } from "jsdom";
import type { EntryDetail, PageKind } from "../lib/content/types";
import type { Block, Inline } from "../lib/doc/model";
import { type PageDoc, bodyKind, buildFromDoc, newDoc } from "../lib/doc/page-doc";
import { NoteCollector, blocksToTiptap, bodyExtensions, inlineDoc, inlineExtensions, inlineFromDoc, tiptapToBlocks } from "../lib/doc/tiptap";
import { getArchivePicture, getImportedDoc, getMediaIndex, getPageSlugs } from "../lib/content/load";
import { archivedDocs } from "../lib/content/archive";
import { resolveKnownSlug } from "../lib/content/namespaces";
import { validateDoc } from "../lib/doc/validate";
import { finishEditing, startEditing } from "../lib/doc/edit-state";

// Discussions (content/archive/talk.json) are edited like any page, so they pass the same gates.
const archived = archivedDocs();
const slugs = [...getPageSlugs(), ...archived.filter((item) => item.kind === "talk").map((item) => item.slug)].sort();
const verbose = process.argv.includes("--verbose");

const schemas = new Map<string, ReturnType<typeof getSchema>>();
const bodySchema = (kind: PageKind) => {
  const key = kind === "article" ? "article" : "place";
  if (!schemas.has(key)) schemas.set(key, getSchema(bodyExtensions(kind)));
  return schemas.get(key)!;
};
const inlineSchema = getSchema(inlineExtensions());

/*
 * Copy, cut, paste and dragging between section editors go through HTML.
 * Every part must come back from its HTML exactly as it was.
 */
const { document: dom } = new JSDOM("").window;
let htmlChecked = 0;
function throughHtml(schema: Schema, node: PMNode, where: string) {
  const holder = dom.createElement("div");
  holder.appendChild(DOMSerializer.fromSchema(schema).serializeFragment(node.content, { document: dom as unknown as Document }));
  // As ProseMirror reads its own clipboard (prosemirror-view parseFromClipboard): whitespace kept.
  const back = PMDOMParser.fromSchema(schema).parse(holder as unknown as HTMLElement, { preserveWhitespace: true });
  htmlChecked += 1;
  const a = JSON.stringify(node.toJSON());
  const b = JSON.stringify(back.toJSON());
  if (a !== b) {
    let at = 0;
    while (at < a.length && a[at] === b[at]) at += 1;
    throw new Error(`${where} changed through copy and paste${verbose ? `\n      before: …${a.slice(Math.max(0, at - 150), at + 150)}\n      after:  …${b.slice(Math.max(0, at - 150), at + 150)}` : ""}`);
  }
}

/** What the editor does: load each part into its schema (which throws on anything invalid), then save. */
export function throughEditor(doc: PageDoc, checkHtml = false): PageDoc {
  const notes = new NoteCollector();
  const inline = (value: Inline[] | null) => {
    const json = inlineSchema.nodeFromJSON(inlineDoc(value, doc.notes));
    json.check();
    if (checkHtml) throughHtml(inlineSchema, json, "a fact");
    return inlineFromDoc(json.toJSON(), notes);
  };
  const fields = {
    ...doc.fields,
    imageCaption: inline(doc.fields.imageCaption),
    parking: inline(doc.fields.parking),
    notes: inline(doc.fields.notes),
    facts: doc.fields.facts.map((fact) => ({ ...fact, value: inline(fact.value) ?? [] })),
  };
  const schema = bodySchema(bodyKind(doc));
  const sections = doc.sections.map((section) => {
    const node = schema.nodeFromJSON(blocksToTiptap(section.blocks, doc.notes));
    node.check();
    if (checkHtml) throughHtml(schema, node, `section ${section.key}`);
    return { key: section.key, blocks: tiptapToBlocks(node.toJSON(), notes) };
  });
  return { ...doc, fields, sections, notes: notes.notes };
}

/* Comparison in meaning, not in tree shape or footnote numbers. */

type Run = { text?: string; br?: true; code?: string; note?: unknown; math?: string; marks: string };

function runs(nodes: Inline[] | null | undefined, notes: Inline[][], marks: string[] = []): Run[] {
  const out: Run[] = [];
  const key = [...marks].sort().join("|");
  for (const node of nodes ?? []) {
    if (node.t === "text") {
      if (!node.v) continue;
      // A line break inside text renders as a space (only <pre> keeps it, and that is a locked block).
      const text = node.v.replace(/\r\n?|\n/g, " ");
      const last = out[out.length - 1];
      if (last?.text !== undefined && last.marks === key) last.text += text;
      else out.push({ text, marks: key });
    } else if (node.t === "code") out.push({ code: node.v, marks: key });
    else if (node.t === "br") out.push({ br: true, marks: key });
    else if (node.t === "ref") out.push({ note: runs(notes[node.n - 1], notes), marks: key });
    else if (node.t === "math") out.push({ math: node.tex, marks: key });
    else if (node.t === "link") out.push(...runs(node.c, notes, [...marks.filter((mark) => !mark.startsWith("link:")), `link:${node.kind}:${node.href}`]));
    else out.push(...runs(node.c, notes, [...marks, node.t]));
  }
  // Merge text runs split by tree shape.
  const merged: Run[] = [];
  for (const run of out) {
    const last = merged[merged.length - 1];
    if (run.text !== undefined && last?.text !== undefined && last.marks === run.marks) last.text += run.text;
    else merged.push({ ...run });
  }
  return merged;
}

function blockKey(block: Block, notes: Inline[][]): string {
  const caption = (value: Inline[] | undefined) => (value ? runs(value, notes) : undefined);
  switch (block.type) {
    case "paragraph":
      return JSON.stringify({ p: runs(block.content, notes), indent: block.indent ?? 0 });
    case "list":
      return JSON.stringify(listKey(block, notes));
    case "image":
      return JSON.stringify({ ...block, image: { ...block.image, caption: caption(block.image.caption) } });
    case "gallery":
      return JSON.stringify({ ...block, caption: caption(block.caption), images: block.images.map((image) => ({ ...image, caption: caption(image.caption) })) });
    case "table":
      return JSON.stringify({ ...block, caption: caption(block.caption), rows: block.rows.map((row) => row.map((cell) => ({ ...cell, content: runs(cell.content, notes) }))) });
    default:
      return JSON.stringify(block);
  }
}

function listKey(list: Extract<Block, { type: "list" }>, notes: Inline[][]): unknown {
  return { ordered: list.ordered, items: list.items.map((item) => ({ c: runs(item.content, notes), k: item.children.map((child) => listKey(child, notes)) })) };
}

function notesOf(detail: EntryDetail): Inline[][] {
  return detail.blocks.find((block): block is Extract<Block, { type: "references" }> => block.type === "references")?.items ?? [];
}

function bodyKeys(detail: EntryDetail): string[] {
  const notes = notesOf(detail);
  return detail.blocks.filter((block) => block.type !== "heading" && block.type !== "references").map((block) => blockKey(block, notes)).sort();
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const problems = new Map<string, string[]>();
const counts = { pages: 0, excerptChanged: 0, headingsMerged: 0, notesReferenced: 0, orphanNotes: 0 };
const note = (slug: string, message: string) => problems.set(slug, [...(problems.get(slug) ?? []), message]);

for (const slug of slugs) {
  counts.pages += 1;
  const imported = getImportedDoc(slug);
  if (!imported) {
    note(slug, "no stored document");
    continue;
  }
  const stored = buildFromDoc(slug, imported.doc, imported.updatedAt);
  const original = stored.detail;
  let built;
  try {
    built = buildFromDoc(slug, throughEditor(imported.doc, true), imported.updatedAt);
  } catch (error) {
    note(slug, `editor rejected the page: ${error instanceof Error ? error.message : String(error)}`);
    continue;
  }
  const after = built.detail;
  const before = original;
  const beforeNotes = notesOf(before);
  const afterNotes = notesOf(after);

  for (const key of ["title", "kind", "lat", "lon", "image", "level", "depth", "access", "life", "wreck", "gas", "contact", "openingHours", "categories", "infoboxType", "tags"] as const) {
    if (!same(before[key], after[key])) note(slug, `${key}: ${JSON.stringify(before[key])} → ${JSON.stringify(after[key])}`);
  }
  for (const key of ["imageCaption", "parking", "notes"] as const) {
    if (!same(runs(before[key], beforeNotes), runs(after[key], afterNotes))) note(slug, `${key} changed`);
  }
  if (!same(before.facts.map((fact) => [fact.key, fact.label, runs(fact.value, beforeNotes)]), after.facts.map((fact) => [fact.key, fact.label, runs(fact.value, afterNotes)]))) note(slug, "facts changed");

  // Footnotes nothing refers to (their marker sat in a heading) become a source list.
  const used = new Set((JSON.stringify(before).match(/"t":"ref","n":\d+/g) ?? []).map((match) => Number(match.split(":").pop())));
  const orphans = beforeNotes.filter((_, index) => !used.has(index + 1));
  counts.orphanNotes += orphans.length;
  const expectedExtra: Block[] = orphans.length ? [{ type: "list", ordered: false, items: orphans.map((content) => ({ content, children: [] })) }] : [];
  const beforeBody = [...bodyKeys(before), ...expectedExtra.map((block) => blockKey(block, beforeNotes))].sort();
  const afterBody = bodyKeys(after);
  if (!same(beforeBody, afterBody)) {
    const lost = beforeBody.filter((key) => !afterBody.includes(key));
    const gained = afterBody.filter((key) => !beforeBody.includes(key));
    note(slug, `text blocks changed: ${lost.length} lost, ${gained.length} new${verbose ? `\n      lost: ${lost.join("\n            ")}\n      new:  ${gained.join("\n            ")}` : ""}`);
  }

  // Headings: every subheading survives; a section heading survives or became a fixed title.
  const afterHeadings = new Set(after.blocks.flatMap((block) => (block.type === "heading" ? [block.text] : [])));
  for (const block of before.blocks) {
    if (block.type !== "heading" || afterHeadings.has(block.text)) continue;
    if (block.level === 2) counts.headingsMerged += 1;
    else note(slug, `subheading lost: ${block.text}`);
  }

  // Footnotes: the same set of texts is referenced.
  const referenced = (detail: EntryDetail, notes: Inline[][]) =>
    [...new Set(JSON.stringify(detail).match(/"t":"ref","n":\d+/g)?.map((match) => JSON.stringify(runs(notes[Number(match.split(":").pop()) - 1], notes))) ?? [])].sort();
  const beforeRefs = referenced(before, beforeNotes);
  const afterRefs = referenced(after, afterNotes);
  counts.notesReferenced += beforeRefs.length;
  if (!same(beforeRefs, afterRefs)) note(slug, `footnotes changed: ${beforeRefs.length} → ${afterRefs.length}`);

  const entry = stored.entry;
  if (entry && built.entry) {
    if (entry.excerpt !== built.entry.excerpt) {
      counts.excerptChanged += 1;
      note(slug, `list excerpt changed: ${JSON.stringify(entry.excerpt)} → ${JSON.stringify(built.entry.excerpt)}`);
    }
    for (const key of ["level", "depth", "access", "tags", "lat", "lon", "image", "kind", "title"] as const) {
      if (!same(entry[key], built.entry[key])) note(slug, `summary ${key} changed`);
    }
  }
}

/*
 * Second gate: opening a stored page in the editor and saving it unchanged
 * must store the same document. The save check (lib/doc/validate.ts) sees
 * what the editor sends; it may not refuse it or change anything in it.
 */
const mediaPaths = new Set([...getMediaIndex().values()].map((value) => value[0]));
// As the save check resolves links (lib/content/live.ts findLiveSlug), minus pages created on the site.
const resolvePage = (target: string) => resolveKnownSlug(target);
let unchangedSaves = 0;
for (const slug of slugs) {
  const stored = getImportedDoc(slug)?.doc;
  if (!stored) {
    note(slug, "no stored document");
    continue;
  }
  const sent = throughEditor(stored);
  // The editor's own path: the form and its starting content, saved untouched.
  const { draft, initial } = startEditing(stored);
  const fromForm = finishEditing(stored, draft, (key) => initial.get(key));
  if (!same(fromForm, sent)) note(slug, "the editor's form changes the page when nothing was edited");
  try {
    const saved = validateDoc(JSON.parse(JSON.stringify(sent)), { base: stored, resolvePage, mediaPaths, uploads: new Map(), archivePicture: getArchivePicture });
    if (same(saved, sent)) unchangedSaves += 1;
    else {
      const parts = (["fields", "sections", "notes", "title", "kind"] as const).filter((key) => !same(saved[key], sent[key]));
      const fields = Object.keys(sent.fields).filter((key) => !same(saved.fields[key as keyof typeof saved.fields], sent.fields[key as keyof typeof sent.fields]));
      note(slug, `unchanged save altered ${parts.join(", ")}${fields.length ? ` (${fields.join(", ")})` : ""}${verbose ? `\n      sent:  ${JSON.stringify(sent).slice(0, 0)}` : ""}`);
      if (verbose) {
        for (const key of fields) console.log(slug, key, JSON.stringify(sent.fields[key as keyof typeof sent.fields]), "→", JSON.stringify(saved.fields[key as keyof typeof saved.fields]));
        sent.sections.forEach((section, index) => {
          const after = saved.sections[index];
          section.blocks.forEach((block, i) => {
            if (!same(block, after.blocks[i])) console.log(slug, section.key, i, JSON.stringify(block).slice(0, 400), "\n   →", JSON.stringify(after.blocks[i]).slice(0, 400));
          });
        });
        sent.notes.forEach((item, i) => {
          if (!same(item, saved.notes[i])) console.log(slug, "note", i, JSON.stringify(item).slice(0, 300), "\n   →", JSON.stringify(saved.notes[i]).slice(0, 300));
        });
      }
    }
  } catch (error) {
    note(slug, `unchanged save refused: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/*
 * Fourth gate: anything a page has can be made (docs/full-editing.md). Every
 * page's text, sent as the text of a new page of its kind, comes back from
 * the save check unchanged: its pictures, galleries, tables, formulas and
 * videos are rebuilt from the archive and the LaTeX, not passed because the
 * page already had them. The facts are left out: an old page may hold
 * values today's rules refuse (the second gate lets those pass unchanged).
 */
let madeAnew = 0;
for (const slug of slugs) {
  const stored = getImportedDoc(slug)?.doc;
  if (!stored) continue;
  const sent = throughEditor(stored);
  const empty = { ...newDoc(bodyKind(stored), stored.title), kind: stored.kind };
  try {
    // The main picture goes too, chosen anew from the archive: its size comes back from the archive's index (all 667 have its size).
    const fields = { ...empty.fields, image: stored.fields.image, imageCaption: stored.fields.imageCaption };
    const saved = validateDoc(JSON.parse(JSON.stringify({ ...sent, fields })), { base: empty, resolvePage, mediaPaths, uploads: new Map(), archivePicture: getArchivePicture });
    // A picture's `file` is its name as the earlier wiki's text wrote it ("oldenburg prop mattduke.jpg"); one put in anew is named by its stored path ("Oldenburg prop mattduke.jpg"). Nothing shown depends on it.
    const shown = (sections: PageDoc["sections"]) => JSON.stringify(sections, (key, value) => (key === "file" ? undefined : value));
    // A caption without a picture (four imported pages) is kept only where the page had it, so not on a page made anew.
    const picture = same(saved.fields.image, stored.fields.image) && same(saved.fields.imageCaption, stored.fields.image ? stored.fields.imageCaption : null);
    if (shown(saved.sections) === shown(sent.sections) && same(saved.notes, sent.notes) && picture) madeAnew += 1;
    else {
      note(slug, "its text, made anew, comes back changed");
      if (verbose)
        sent.sections.forEach((section, index) => {
          section.blocks.forEach((block, i) => {
            const after = saved.sections[index].blocks[i];
            if (shown([{ key: "", blocks: [block] }]) !== shown([{ key: "", blocks: [after] }])) console.log(slug, section.key, i, JSON.stringify(block).slice(0, 400), "\n   →", JSON.stringify(after).slice(0, 400));
          });
        });
    }
  } catch (error) {
    note(slug, `its text, made anew, is refused: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/*
 * Third gate: the converter (scripts/wiki/archive.ts, build-content.ts) and
 * the save check must agree on where a link goes. The save check keeps links
 * already in the page, so gate 2 cannot see a disagreement: every page link
 * must resolve to itself.
 */
function pageLinks(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) for (const item of value) pageLinks(item, out);
  else if (value && typeof value === "object") {
    const node = value as Record<string, unknown>;
    if (node.t === "link" && node.kind === "page" && typeof node.href === "string") out.push(node.href);
    for (const child of Object.values(node)) pageLinks(child, out);
  }
  return out;
}
let linksChecked = 0;
const linked = [...getPageSlugs().map((slug) => ({ slug, doc: getImportedDoc(slug)?.doc })), ...archived.map((item) => ({ slug: item.slug, doc: item.page.doc }))];
for (const { slug, doc } of linked) {
  for (const href of pageLinks(doc)) {
    linksChecked += 1;
    const found = resolvePage(href);
    if (found !== href) note(slug, `link to ${href} resolves to ${found ?? "nothing"}`);
  }
}

for (const [slug, list] of problems) console.log(`${slug}\n  ${list.join("\n  ")}`);
console.log(`\n${counts.pages} pages, ${problems.size} with differences (${counts.excerptChanged} list excerpts changed; ${counts.notesReferenced} referenced footnotes checked). ${unchangedSaves} pages saved unchanged through the save check; ${madeAnew} pages' text made anew; ${htmlChecked} sections and facts survived copy and paste; ${linksChecked} page links in ${linked.length} documents lead where the save check sends them.`);
process.exit(problems.size > 0 ? 1 : 0);
