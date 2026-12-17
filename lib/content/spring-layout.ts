import { createHash } from "node:crypto";
import { getImportedDoc } from "@/lib/content/load";
import type { PageDoc } from "@/lib/doc/page-doc";

const digest = (doc: PageDoc) => createHash("sha256").update(JSON.stringify(doc)).digest("hex");

// Only the reviewed revision and import pair. Leave any other edits and the
// historical document untouched. The next normal save stores the new outline.
export function springLayout(slug: string, id: number, saved: PageDoc): PageDoc {
  if (slug !== "Spring" || id !== 6 || digest(saved) !== "11dc9aac8f14a66230ab54d716ad8d0b4e289902465568bf76d6532091031b73") return saved;
  const source = getImportedDoc(slug)?.doc;
  if (!source || digest(source) !== "74f44c0ced9702a0a34ecc0a94117d8922f9a5cf2355b2a72f3e503cc3fd10c1") return saved;
  const doc = structuredClone(source);
  const savedGallery = saved.sections.flatMap(section => section.blocks).filter(block => block.type === "gallery")[1];
  const gallery = doc.sections[0].blocks.filter(block => block.type === "gallery")[3];
  gallery.images = savedGallery.images;
  return doc;
}
