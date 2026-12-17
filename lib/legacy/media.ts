import descriptions from "@/content/archive/file-descriptions.json";
import type { Block } from "@/lib/doc/model";
import { displayPath, displaySrc, mediaUrl } from "@/lib/media-url";
import { getPictureFacts } from "@/lib/pictures";
import { nameKey, wikiHref } from "@/lib/wiki-namespaces";
import { linkIndex } from "./index";

/**
 * MediaWiki normalizes titles to NFC. A subset of the actual database keys
 * use decomposed letters. Also, three pairs of files differ only in case.
 * Always prefer the exact spelling, never guess between two photographers.
 */
function fileIndex() {
  const paths = new Map<string, string>();
  const names = new Map<string, string>();
  const folded = new Map<string, string | null>();
  for (const path of Object.keys(getPictureFacts())) {
    const normalized = path.normalize();
    const file = normalized.slice(normalized.lastIndexOf("/") + 1);
    paths.set(normalized, path);
    names.set(file, path);
    const key = nameKey(file);
    folded.set(key, folded.has(key) ? null : path);
  }
  return { paths, names, folded };
}

let index: ReturnType<typeof fileIndex> | undefined;
const files = () => (index ??= fileIndex());

export function storedPath(path: string): string | null {
  if (!path.startsWith("display/")) return files().paths.get(path.normalize()) ?? null;
  const original = path.slice("display/".length).normalize();
  const stored = files().paths.get(original) ?? files().paths.get(original.replace(/\.jpg$/, ""));
  return stored && displayPath(stored).normalize() === path.normalize() ? displayPath(stored) : null;
}

export function fileByName(name: string): string | null {
  const value = name.trim().replaceAll(" ", "_").normalize();
  const exact = files().names.get(value);
  if (exact) return exact;
  const alias = linkIndex().aliases.get(nameKey("Fil:" + value));
  if (alias) return files().names.get(alias.slice(4)) ?? null;
  return files().folded.get(nameKey(value)) ?? null;
}

export function filePage(title: string): string | null {
  const name = /^(?:fil|bilde|file|image):(.+)$/i.exec(title)?.[1];
  return name ? fileByName(name) : null;
}

const descriptionsByName = new Map(Object.entries(descriptions).map(([slug, value]) =>
  [nameKey(slug), { slug, updatedAt: value.updatedAt, blocks: value.blocks as Block[] }]));

/** A description whose file was already missing on the wiki. */
export function descriptionOnly(title: string) {
  return descriptionsByName.get(nameKey(title.replace(/^(?:file|image|bilde):/i, "Fil:"))) ?? null;
}

export function fileTitle(path: string) {
  return "Fil:" + path.slice(path.lastIndexOf("/") + 1).normalize();
}

/** Original and generated thumb addresses. Redirect only to published media. */
export function legacyImage(parts: string[]): string | null {
  const thumb = parts[0] === "thumb";
  if (parts.length !== (thumb ? 5 : 3) || parts.some(part => /[/\\]/.test(part))) return null;
  const [dir, hash, name, size] = thumb ? parts.slice(1) : parts;
  if (!/^[a-f0-9]$/i.test(dir) || !/^[a-f0-9]{2}$/i.test(hash)) return null;
  if (thumb && !/^\d+px-.+/i.test(size)) return null;
  const path = storedPath(`images/${dir}/${hash}/${name}`) ?? fileByName(name);
  if (!path && !thumb && /\.(pdf|mp4)$/i.test(name)) {
    const description = descriptionOnly("Fil:" + name);
    if (description) return wikiHref(description.slug);
  }
  const src = mediaUrl(path);
  return thumb && src ? displaySrc(src) : src;
}
