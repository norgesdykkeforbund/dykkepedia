import type { Metadata } from "next";
import Link from "@/components/hover-prefetch-link";
import { Search } from "lucide-react";
import { Footer } from "@/components/footer";
import { KindBadge } from "@/components/ui";
import { searchPages } from "@/lib/content/search-index";
import { wikiHref } from "@/lib/wiki-namespaces";

type Props = { searchParams: Promise<{ q?: string | string[] }> };

const count = new Intl.NumberFormat("nb-NO");

async function queryOf(searchParams: Props["searchParams"]): Promise<string> {
  const { q } = await searchParams;
  return (Array.isArray(q) ? q[0] : (q ?? "")).trim().slice(0, 100);
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const q = await queryOf(searchParams);
  return { title: q ? `Søk etter «${q}»` : "Søk", robots: { index: false } };
}

/** Full-text search over the pages, edits included (docs/full-text-search.md). The header search links here. */
export default async function SearchPage({ searchParams }: Props) {
  const q = await queryOf(searchParams);
  const { words, total, hits, corrected } = await searchPages(q);

  return (
    <>
      <main id="innhold" className="flex-1">
        <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-6 sm:px-6">
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Søk i all tekst</h1>
          <form action="/sok" role="search" className="mt-4 flex gap-2">
            <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-lg border border-border bg-card px-3 shadow-sm focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/40">
              <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <input
                type="search"
                name="q"
                defaultValue={q}
                aria-label="Søk i all tekst"
                placeholder="Ord fra teksten på sidene …"
                className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none focus-visible:outline-none placeholder:text-muted-foreground/80"
              />
            </label>
            <button type="submit" className="h-11 shrink-0 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
              Søk
            </button>
          </form>

          {words.length === 0 ? (
            q ? <p className="mt-6 text-sm text-muted-foreground">Skriv minst to bokstaver.</p> : null
          ) : total === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              {words.length > 1
                ? `Ingen sider inneholder alle ordene i «${q}». Prøv færre ord.`
                : `Ingen sider inneholder «${q}». Sjekk stavemåten, eller prøv en kortere form av ordet.`}
            </div>
          ) : (
            <>
              {corrected ? (
                <p className="mt-6 text-sm text-muted-foreground">
                  Viser treff for «{corrected.query}».
                </p>
              ) : null}
              <p className={`${corrected ? "mt-1" : "mt-6"} text-sm text-muted-foreground`}>
                <strong className="font-semibold text-ink tabular">{count.format(total)}</strong> treff{corrected ? null : <> for «{q}»</>}
                {total > hits.length ? `. Viser de ${hits.length} beste.` : ""}
              </p>
              <ol className="mt-3 divide-y divide-border border-y border-border">
                {hits.map((hit) => (
                  <li key={hit.slug} className="py-4">
                    <Link href={wikiHref(hit.slug)} className="font-semibold text-ink hover:underline">
                      {hit.title}
                    </Link>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      <KindBadge kind={hit.kind} className="mr-2 align-middle" />
                      {hit.kind === "article" ? null : (hit.place ?? "Ukjent sted")}
                    </p>
                    {hit.snippet.length > 0 ? (
                      <p className="mt-1.5 break-words text-sm leading-6 text-foreground/85">
                        {hit.snippet.map((segment, index) =>
                          segment.mark ? (
                            <mark key={index} className="rounded-sm bg-warn/30 px-px text-ink">
                              {segment.text}
                            </mark>
                          ) : (
                            segment.text
                          )
                        )}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
