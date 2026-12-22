import { ChevronDown, History } from "lucide-react";
import Link, { HoverPrefetchLink } from "@/components/hover-prefetch-link";
import { OldWikiBadge, SizeChange, Who } from "@/components/history/version-parts";
import { type Version, formatWhen, versionHref, wikiHref } from "@/lib/version";

/**
 * At the top of a page, beside Diskusjon and Rediger: the way to its history, with how many versions there are
 * (owner, 2026-12-05: pages should show their history; the changelog below sits at the foot of the page, folded).
 */
export function HistoryLink({ slug, count }: { slug: string; count: number }) {
  return (
    <Link
      href={`${wikiHref(slug)}/historikk`}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-semibold text-ink no-underline hover:bg-muted"
     
    >
      <History className="size-4" aria-hidden />
      Historikk
      <span className="rounded-full bg-muted px-1.5 py-0.5 text-xs font-semibold tabular text-muted-foreground">
        {count}
        <span className="sr-only"> {count === 1 ? "versjon" : "versjoner"}</span>
      </span>
    </Link>
  );
}

/**
 * A page's changes, newest first, folded: the closed line says how many and
 * the latest; open, every version on this site and the old wiki, each
 * linking to what it changed.
 */
export function Changelog({ slug, versions }: { slug: string; versions: Version[] }) {
  const latest = versions[0];
  if (!latest) return null;
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-lg py-1 [&::-webkit-details-marker]:hidden">
        <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
          <History className="size-4" aria-hidden />
          Endringer
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular text-muted-foreground">{versions.length}</span>
        </span>
        <span className="min-w-0 text-muted-foreground">
          Sist oppdatert {formatWhen(latest.at)} av {latest.by ? latest.by.name : "anonym"}
        </span>
        <ChevronDown className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>

      <ol className="mt-3 divide-y divide-border border-y border-border">
        {versions.map((version, index) => (
          <li key={version.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-2.5">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <HoverPrefetchLink href={versionHref(slug, versions, index)} className="font-semibold tabular text-link underline-offset-2 hover:underline">
                  {formatWhen(version.at) || "Første versjon"}
                </HoverPrefetchLink>
                <Who version={version} />
                {version.source === "wiki" ? <OldWikiBadge /> : null}
                {version.current ? <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-semibold text-white">Nå</span> : null}
              </p>
              <p className="mt-0.5 break-words text-muted-foreground">{version.comment ?? "Uten kommentar"}</p>
            </div>
            <SizeChange delta={version.delta} className="pt-0.5" />
          </li>
        ))}
      </ol>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
        <Link href={`${wikiHref(slug)}/historikk`} className="font-semibold text-link underline underline-offset-2">
          Sammenlign versjoner
        </Link>
        <Link href="/siste-endringer" className="font-semibold text-link underline underline-offset-2">
          Siste endringer på Dykkepedia
        </Link>
      </p>
    </details>
  );
}
