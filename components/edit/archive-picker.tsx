"use client";

/**
 * Pictures from the archive (/bilder) for the editor: searched by file name,
 * page and «Foto», with the page's own pictures first (those it shows or once
 * showed). The list (GET /api/bildearkiv, lib/archive-pictures.ts) is fetched
 * the first time the picker opens, once per visit. Thumbnails ask for the
 * sizes /bilder and the galleries ask for, so the resizer's copies are shared.
 */
import { Check, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { ArchiveEntry } from "@/lib/archive-pictures";
import type { ImageRef } from "@/lib/doc/model";
import { mediaUrl } from "@/lib/media-url";
import { cn } from "@/lib/utils";
import { MediaImage } from "@/components/media-image";

let archive: Promise<ArchiveEntry[]> | null = null;

function loadArchive(): Promise<ArchiveEntry[]> {
  archive ??= fetch("/api/bildearkiv").then(async (response) => {
    if (!response.ok) throw new Error("Bildearkivet svarte ikke.");
    return (await response.json()) as ArchiveEntry[];
  });
  // A failed fetch is tried again the next time the picker opens.
  archive.catch(() => {
    archive = null;
  });
  return archive;
}

const PER_PAGE = 48;

const fold = (text: string) => text.toLocaleLowerCase("nb-NO").replaceAll("_", " ").normalize("NFC");

/** A picture's file name as pages show it ("Kongstind baug.jpg"). */
export const fileOf = (path: string) => path.slice(path.lastIndexOf("/") + 1).replaceAll("_", " ");

/** An archive picture as a page holds it; the save check takes its name and size from the archive again. */
export function archiveImage([path, width, height]: ArchiveEntry): ImageRef {
  return { file: fileOf(path), src: path, width, height };
}

export function ArchivePicker({ slug, multiple, chosen, onChange }: { slug: string | null; multiple: boolean; chosen: ArchiveEntry[]; onChange: (chosen: ArchiveEntry[]) => void }) {
  const [entries, setEntries] = useState<ArchiveEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PER_PAGE);

  useEffect(() => {
    let live = true;
    loadArchive().then(
      (list) => live && setEntries(list),
      () => live && setFailed(true)
    );
    return () => {
      live = false;
    };
  }, []);

  const own = useMemo(() => (entries && slug ? entries.filter((entry) => entry[3].includes(slug)) : []), [entries, slug]);
  const matches = useMemo(() => {
    if (!entries) return [];
    const ordered = own.length ? [...own, ...entries.filter((entry) => !own.includes(entry))] : entries;
    const words = fold(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) return ordered;
    return ordered.filter(([path, , , places, credit]) => {
      const text = fold(`${fileOf(path)} ${places.join(" ")} ${credit ?? ""}`);
      return words.every((word) => text.includes(word));
    });
  }, [entries, own, query]);

  const toggle = (entry: ArchiveEntry) => {
    const at = chosen.indexOf(entry);
    if (!multiple) onChange(at >= 0 ? [] : [entry]);
    else onChange(at >= 0 ? chosen.filter((item) => item !== entry) : [...chosen, entry]);
  };

  if (failed) return <p className="py-6 text-sm text-danger-ink">Fikk ikke hentet bildearkivet. Lukk og prøv igjen.</p>;
  if (!entries) return <p className="py-6 text-sm text-muted-foreground">Henter bildearkivet …</p>;

  return (
    <div className="grid gap-3">
      <label className="relative block">
        <span className="sr-only">Søk i bildearkivet</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setShown(PER_PAGE);
          }}
          placeholder="Søk etter filnavn, side eller fotograf"
          className="h-10 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm focus:border-ring focus:outline-none"
        />
      </label>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {query.trim() ? `${matches.length.toLocaleString("nb-NO")} treff` : own.length ? `${own.length} ${own.length === 1 ? "bilde" : "bilder"} fra denne siden` : `${entries.length.toLocaleString("nb-NO")} bilder`}
      </p>
      {matches.length === 0 ? <p className="py-4 text-sm text-muted-foreground">Ingen bilder passer søket.</p> : null}
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {matches.slice(0, shown).map((entry) => {
          const [path, width, height] = entry;
          const at = chosen.indexOf(entry);
          return (
            <li key={path} className="min-w-0">
              <button
                type="button"
                onClick={() => toggle(entry)}
                aria-pressed={at >= 0}
                title={fileOf(path)}
                className={cn("group block w-full rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", at >= 0 && "ring-2 ring-primary ring-offset-2 ring-offset-card")}
              >
                <span className="relative block aspect-square overflow-hidden rounded-lg bg-muted">
                  <MediaImage src={mediaUrl(path)!} alt="" fill sizes="(min-width: 640px) 240px, 50vw" className="object-cover" />
                  {at >= 0 ? (
                    <span className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                      {multiple ? at + 1 : <Check className="size-3.5" aria-hidden />}
                    </span>
                  ) : null}
                </span>
                <span className="mt-1 block truncate text-[11px] leading-4 text-muted-foreground">{fileOf(path)}</span>
                <span className="sr-only">
                  {width} × {height} piksler
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {matches.length > shown ? (
        <button type="button" onClick={() => setShown((count) => count + PER_PAGE)} className="h-9 justify-self-center rounded-lg px-3 text-sm font-semibold text-link hover:bg-muted">
          Vis flere
        </button>
      ) : null}
    </div>
  );
}
