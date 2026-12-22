import { readingHref } from "@/lib/wiki-namespaces";
import { canEditPage } from "@/lib/accounts/page-access";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ArticleView } from "@/components/detail/article-view";
import { EntryView } from "@/components/detail/entry-view";
import { RestoreButton } from "@/components/edit/restore-button";
import Link, { HoverPrefetchLink } from "@/components/hover-prefetch-link";
import { OldWikiBadge, SizeChange, Who } from "@/components/history/version-parts";
import { getLivePage } from "@/lib/content/live";
import type { EntryDetail } from "@/lib/content/types";
import { type FieldChange, diffDocs } from "@/lib/doc/diff";
import { buildFromDoc } from "@/lib/doc/page-doc";
import { pageVersions, versionDoc } from "@/lib/history";
import { editingAvailable } from "@/lib/revisions";
import { cn } from "@/lib/utils";
import { type Version, compareHref, formatWhen, wikiHref } from "@/lib/version";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ vis?: string; fra?: string; til?: string; mangler?: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const live = await getLivePage((await params).slug);
  return { title: live && "page" in live ? `Historikk for ${live.page.title}` : "Historikk", robots: { index: false } };
}

/** "26. juli 2026, 12:26 · Magto", for the version pickers. */
function optionLabel(version: Version) {
  return [formatWhen(version.at) || "Første versjon", version.by?.name ?? "anonym", version.source === "wiki" ? "forrige versjon" : null, version.current ? "nå" : null]
    .filter(Boolean)
    .join(" · ");
}

type Comparison =
  | { older: Version; newer: Version; olderIndex: number; newerIndex: number; page: EntryDetail; changes: FieldChange[]; textChanged: boolean }
  | { older: Version; newer: Version; olderIndex: number; newerIndex: number; page: null };

export default async function HistoryPage({ params, searchParams }: Props) {
  const live = await getLivePage((await params).slug);
  if (!live) notFound();
  if ("redirect" in live) permanentRedirect(`${wikiHref(live.redirect)}/historikk`);
  const { slug, title } = live.page;
  const canRestore = editingAvailable && await canEditPage(slug);
  const pageHref = readingHref(slug);
  const versions = await pageVersions(slug, { imported: live.imported, saved: live.revisionId !== null });
  const { vis, fra, til, mangler } = await searchParams;
  const indexOf = (key: string | undefined) => (key ? versions.findIndex((version) => version.key === key) : -1);

  // Two versions compared: `til` against `fra`, by default the version before it.
  let comparison: Comparison | null = null;
  if (til) {
    let newerIndex = indexOf(til);
    let olderIndex = fra ? indexOf(fra) : newerIndex + 1;
    if (newerIndex >= 0 && olderIndex >= 0 && olderIndex < versions.length && olderIndex !== newerIndex) {
      // Newest first: the older version has the higher index.
      if (olderIndex < newerIndex) [olderIndex, newerIndex] = [newerIndex, olderIndex];
      const older = versions[olderIndex];
      const newer = versions[newerIndex];
      const [olderDoc, newerDoc] = await Promise.all([versionDoc(slug, older.key), versionDoc(slug, newer.key)]);
      if (olderDoc && newerDoc) {
        const result = diffDocs(olderDoc, newerDoc);
        comparison = { older, newer, olderIndex, newerIndex, page: buildFromDoc(slug, result.doc, null).detail, changes: result.fields, textChanged: result.textChanged };
      } else {
        comparison = { older, newer, olderIndex, newerIndex, page: null };
      }
    }
  }

  // One version on its own.
  const shownIndex = comparison ? -1 : indexOf(vis);
  const shownDoc = shownIndex >= 0 ? await versionDoc(slug, versions[shownIndex].key) : null;
  const shownPage = shownDoc ? buildFromDoc(slug, shownDoc, null).detail : null;

  const pickFra = comparison?.older.key ?? versions[1]?.key;
  const pickTil = comparison?.newer.key ?? versions[0]?.key;

  const list = (
    <ol className="divide-y divide-border border-y border-border">
      {versions.map((version, index) => {
        const highlighted = comparison ? index === comparison.olderIndex || index === comparison.newerIndex : index === shownIndex;
        return (
          <li key={version.key} className={cn("flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3", highlighted && "-mx-3 rounded-lg bg-muted/70 px-3")}>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span className="font-semibold tabular text-ink">{formatWhen(version.at) || "Første versjon"}</span>
                <Who version={version} />
                {version.source === "wiki" ? <OldWikiBadge /> : null}
                {version.current ? <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-semibold text-white">Nå</span> : null}
                <SizeChange delta={version.delta} />
              </p>
              <p className="mt-0.5 break-words text-sm text-muted-foreground">{version.comment ?? "Uten kommentar"}</p>
            </div>
            <div className="flex items-center gap-3">
              {index < versions.length - 1 ? (
                <HoverPrefetchLink href={compareHref(slug, version.key)} className="text-xs font-semibold text-link underline underline-offset-2">
                  Endringer
                </HoverPrefetchLink>
              ) : null}
              <HoverPrefetchLink href={`?vis=${version.key}`} scroll={false} className="text-xs font-semibold text-link underline underline-offset-2">
                Vis
              </HoverPrefetchLink>
              {version.restore === null || !canRestore ? null : <RestoreButton slug={slug} target={version.restore} label="Gjenopprett" />}
            </div>
          </li>
        );
      })}
    </ol>
  );

  return (
    <main id="innhold" className="flex-1">
      <header className="title-band">
        <div className="mx-auto w-full max-w-3xl px-4 pb-8 pt-5 sm:px-6 sm:pt-6">
          <nav aria-label="Brødsmulesti" className="text-sm text-muted-foreground">
            <Link href={pageHref} className="hover:text-foreground hover:underline">
              ← {title}
            </Link>
          </nav>
          <h1 className="mt-4 text-balance break-words font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">Historikk for {title}</h1>

        </div>
      </header>
      <div className="mx-auto w-full max-w-3xl px-4 pt-6 sm:px-6">
        {mangler || (vis && !shownPage) || (til && !comparison) ? (
          <p role="status" className="mb-5 rounded-xl border border-border bg-muted p-4">Denne versjonen finnes ikke i arkivet.</p>
        ) : null}
        {versions.length > 1 ? (
          <form method="get" className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Fra
              <select name="fra" defaultValue={pickFra} className="h-9 w-full min-w-0 rounded-lg border border-border bg-background px-2 text-sm text-ink">
                {versions.map((version) => (
                  <option key={version.key} value={version.key}>
                    {optionLabel(version)}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Til
              <select name="til" defaultValue={pickTil} className="h-9 w-full min-w-0 rounded-lg border border-border bg-background px-2 text-sm text-ink">
                {versions.map((version) => (
                  <option key={version.key} value={version.key}>
                    {optionLabel(version)}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="h-9 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
              Sammenlign
            </button>
          </form>
        ) : null}

        {comparison || shownPage ? null : <div className="mt-6 pb-10">{list}</div>}
      </div>

      {comparison ? (
        <section className="mt-6 border-t border-border bg-muted/30 pt-5" aria-labelledby="sammenligning">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <h2 id="sammenligning" className="sr-only">
              Endringer
            </h2>
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              {[
                { side: "Fra", version: comparison.older, mark: "diff-del" },
                { side: "Til", version: comparison.newer, mark: "diff-ins" },
              ].map(({ side, version, mark }) => (
                <div key={side} className="min-w-0 rounded-xl border border-border bg-card p-3">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className={cn(mark, "font-semibold no-underline")}>{side}</span>
                    <span className="font-semibold tabular text-ink">{formatWhen(version.at) || "Første versjon"}</span>
                    <Who version={version} />
                    {version.source === "wiki" ? <OldWikiBadge /> : null}
                  </p>
                  <p className="mt-1 break-words text-muted-foreground">{version.comment ?? "Uten kommentar"}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                <ins className="diff-ins">Lagt til</ins>
                <del className="diff-del">Fjernet</del>
              </span>
              <span className="flex gap-x-5">
                {comparison.olderIndex < versions.length - 1 ? (
                  <Link href={compareHref(slug, comparison.older.key)} scroll={false} className="font-semibold text-link underline underline-offset-2">
                    ← Eldre endring
                  </Link>
                ) : null}
                {comparison.newerIndex > 0 ? (
                  <Link href={compareHref(slug, versions[comparison.newerIndex - 1].key)} scroll={false} className="font-semibold text-link underline underline-offset-2">
                    Nyere endring →
                  </Link>
                ) : null}
              </span>
            </p>
            {comparison.page === null ? (
              <p className="mt-4 rounded-xl border border-border bg-card p-4 text-sm">En av versjonene var bare en omdirigering til en annen side, og kan ikke sammenlignes.</p>
            ) : !comparison.textChanged && comparison.changes.length === 0 ? (
              <p className="mt-4 rounded-xl border border-border bg-card p-4 text-sm">Ingen forskjell i tekst eller fakta mellom disse versjonene.</p>
            ) : !comparison.textChanged ? (
              <p className="mt-4 text-sm text-muted-foreground">Teksten er lik; bare faktaene er endret.</p>
            ) : null}
          </div>
          {comparison.page ? (
            comparison.page.kind === "article" ? (
              <ArticleView page={comparison.page} summary={null} preview changes={comparison.changes} />
            ) : (
              <EntryView page={comparison.page} summary={null} preview changes={comparison.changes} />
            )
          ) : (
            <div className="pb-10" />
          )}
        </section>
      ) : null}

      {shownPage ? (
        <section className="border-t border-border bg-muted/30 pt-4" aria-label="Versjon">
          <p className="mx-auto max-w-3xl px-4 text-sm font-semibold text-ink sm:px-6">{formatWhen(versions[shownIndex].at) || "Første versjon"}, slik siden så ut</p>
          {shownPage.kind === "article" ? <ArticleView page={shownPage} summary={null} preview changes={[]} /> : <EntryView page={shownPage} summary={null} preview changes={[]} />}
        </section>
      ) : null}

      {comparison || shownPage ? (
        <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-8 sm:px-6">
          <h2 className="mb-3 font-display text-xl font-bold text-ink">Alle versjoner</h2>
          {list}
        </div>
      ) : null}
    </main>
  );
}
