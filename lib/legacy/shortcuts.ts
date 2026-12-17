/**
 * Resolve archived redirects before the static page cache. Aliases such as
 * Fmf and FMF collide on case-insensitive filesystems. Redirect responses
 * generated on a cache miss also risk two Location headers (Next.js #82117).
 * Keep this path free of database calls and document parsing.
 */
import redirects from "@/content/redirects.json";
import { nameKey, readingHref, splitNamespace, wikiHref } from "@/lib/wiki-namespaces";
import { linkIndex } from "./index";

const replacements = new Map([
  ["blomster tabell", "/oversikt?kategori=Blomster"],
  ["vrak tabell", "/oversikt?type=vrak"],
  ["vrak tabell fylke", "/oversikt?type=vrak&sort=fylke"],
  ["trimix vrak", "/oversikt?type=vrak&kategori=Trimix"],
  ["property:coordinates", wikiHref("Property:Posisjon")],
  ["property:gassmerknad", wikiHref("Property:Gassmerknader")],
  // Algerøy redirected to the missing Algrøyna. Show the places by name.
  ["algerøy", "/oversikt?q=Alger%C3%B8y"],
]);

function categoryHref(category: string) {
  const key = nameKey(category);
  if (key === "vrak") return "/oversikt?type=vrak";
  if (key === "dykkebutikker") return "/oversikt?type=butikk";
  if (key === "dykkeklubber") return "/oversikt?type=klubb";
  if (key === "grottedykking") return "/oversikt?kategori=Grottedykk";
  const label = linkIndex().categories.get(key);
  return label ? "/oversikt?kategori=" + encodeURIComponent(label) : null;
}

const redirected = new Map(Object.entries(redirects));
const folded = new Map([...redirected].map(([title, slug]) => [nameKey(title), slug]));

/** Shortcuts, renamed namespaces and the old generated lists. */
export function replacement(title: string): string | null {
  const key = nameKey(title);
  const redirect = redirected.get(title) ?? folded.get(key);
  if (redirect) return redirect === title ? null : redirect === "Forside" ? "/oversikt" : readingHref(redirect);
  const target = linkIndex().aliases.get(key) ?? title;
  const category = /^(?:kategori|category):(.+)/i.exec(target);
  if (category) return categoryHref(category[1]);
  if (target !== title && !target.startsWith("Fil:")) return readingHref(target);
  const ns = splitNamespace(title);
  if (ns?.ns === "project") {
    if (nameKey(ns.rest) === "opphavsrett") return "/om#lisens";
    if (nameKey(ns.rest) === "personvern") return "/om#personvern";
  }
  return replacements.get(key) ?? null;
}

// The four old worklists and scratch pages were deliberately retired.
// Distinguish them from typos and from articles that have moved.
const retired = new Set(["buglist", "dykkewiki todolist", "dykkewiki todolist utført", "sandbox"]);
export function retiredProject(title: string) {
  const ns = splitNamespace(title);
  return retired.has(nameKey(ns?.ns === "project" ? ns.rest : title));
}

export function retiredResponse() {
  return new Response(
    '<!doctype html><html lang="nb"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Dykkepedia</title><p>Denne siden er utgått.</p><a href="/om#kildekode">Kildekode og feilrapportering</a></html>',
    { status: 410, headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" } },
  );
}
