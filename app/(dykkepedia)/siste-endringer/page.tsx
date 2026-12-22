import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import Link, { HoverPrefetchLink } from "@/components/hover-prefetch-link";
import { OldWikiBadge, SizeChange, Who } from "@/components/history/version-parts";
import { type Change, recentChanges } from "@/lib/history";
import { wikiHref } from "@/lib/version";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Siste endringer",
  description: "Alle endringer på Dykkepedia, nyeste først.",
  robots: { index: false },
};

const PER_PAGE = 100;
const day = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Oslo" });
const time = new Intl.DateTimeFormat("nb-NO", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
const count = new Intl.NumberFormat("nb-NO");

type Props = { searchParams: Promise<{ side?: string }> };

export default async function RecentChangesPage({ searchParams }: Props) {
  const requested = Number((await searchParams).side ?? 1);
  const page = Number.isInteger(requested) && requested >= 1 ? requested : 1;
  const { changes, total } = await recentChanges(page, PER_PAGE);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));

  // One heading per day, as the changes come.
  const days: Array<{ label: string; changes: Change[] }> = [];
  for (const change of changes) {
    const label = change.at ? day.format(new Date(change.at)) : "Uten dato";
    if (days[days.length - 1]?.label !== label) days.push({ label, changes: [] });
    days[days.length - 1].changes.push(change);
  }
  const first = (page - 1) * PER_PAGE + 1;

  const pager = (
    <nav aria-label="Sider" className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground tabular">
        {changes.length > 0 ? `${count.format(first)}–${count.format(first + changes.length - 1)} av ${count.format(total)}` : `Ingen endringer på side ${page}`}
      </span>
      <span className="flex gap-5">
        {page > 1 ? (
          <Link href={page === 2 ? "/siste-endringer" : `/siste-endringer?side=${page - 1}`} className="font-semibold text-link underline underline-offset-2">
            ← Nyere
          </Link>
        ) : null}
        {page < pages ? (
          <Link href={`/siste-endringer?side=${page + 1}`} className="font-semibold text-link underline underline-offset-2">
            Eldre →
          </Link>
        ) : null}
      </span>
    </nav>
  );

  return (
    <>
      <main id="innhold" className="flex-1">
        <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-6 sm:px-6">
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Siste endringer</h1>
          <div className="mt-6">{pager}</div>
          {days.map((group) => (
            <section key={group.label} className="mt-6">
              <h2 className="text-sm font-semibold first-letter:uppercase text-ink">{group.label}</h2>
              <ol className="mt-2 divide-y divide-border border-y border-border">
                {group.changes.map((change) => (
                  <li key={`${change.slug}-${change.key}`} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] gap-x-3 py-2.5 text-sm">
                    <span className="tabular text-muted-foreground">{change.at ? time.format(new Date(change.at)) : ""}</span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <HoverPrefetchLink href={wikiHref(change.slug)} className="font-semibold text-ink hover:underline">
                          {change.title}
                        </HoverPrefetchLink>
                        <HoverPrefetchLink href={change.href} className="text-xs font-semibold text-link underline underline-offset-2">
                          {change.first ? "Vis" : "Endringer"}
                        </HoverPrefetchLink>
                        <Who version={change} />
                        {change.source === "wiki" ? <OldWikiBadge /> : null}
                      </p>
                      {change.comment ? <p className="mt-0.5 line-clamp-2 break-words text-muted-foreground">{change.comment}</p> : null}
                    </div>
                    <SizeChange delta={change.delta} className="pt-0.5" />
                  </li>
                ))}
              </ol>
            </section>
          ))}
          <div className="mt-6">{pager}</div>
        </div>
      </main>
      <Footer />
    </>
  );
}
