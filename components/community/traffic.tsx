import type { TrafficRange } from "@/lib/traffic-range";
import { trafficReport } from "@/lib/traffic-report";
import { getLiveArticles, getLiveEntries } from "@/lib/content/live";
import { wikiHref } from "@/lib/wiki-namespaces";
import { TrafficTrend } from "./traffic-chart";

type TrafficRow = { title: string; count: number; slug?: string };
const time = new Intl.DateTimeFormat("nb-NO", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Oslo" });
type Counts = Map<string, number>;
const numbers = new Intl.NumberFormat("nb-NO");

function Ranking({ title, rows, note }: { title: string; rows: TrafficRow[]; note?: string }) {
  return <section className="min-w-0 rounded-xl border border-border bg-card p-5">
    <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
    {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    {!rows.length && !note && <p className="mt-4 text-sm text-muted-foreground">Ingen registrerte visninger.</p>}
    <ol className="mt-3 divide-y divide-border">
      {rows.map(row => <li key={row.slug ?? row.title} className="relative flex items-center justify-between gap-3 py-2.5 text-sm">
        {row.slug ? <a className="min-w-0 break-words font-medium text-link hover:underline" href={wikiHref(row.slug)}>{row.title}</a> : <span>{row.title}</span>}
        <span className="font-semibold tabular-nums">{numbers.format(row.count)}</span>
        <span aria-hidden className="absolute bottom-0 left-0 h-0.5 rounded-full bg-sky-600" style={{ width: `${100 * row.count / rows[0].count}%` }} />
      </li>)}
    </ol>
  </section>;
}

function ranked(counts: Counts) {
  return Array.from(counts, ([title, count]) => ({ title, count })).sort(byCount);
}

function byCount(a: TrafficRow, b: TrafficRow) {
  return b.count - a.count || a.title.localeCompare(b.title, "nb");
}

export async function Traffic({ range }: { range: TrafficRange }) {
  const { days, areas, pages, referrals, mtime, offline } = await trafficReport(range);
  if (!days.length) return <p className="mt-3">{offline ? "Sidevisninger er midlertidig utilgjengelige." : "Ingen sidevisninger i denne perioden."}</p>;
  const total = days.reduce((sum, row) => sum + row.count, 0);
  const [entries, articles] = await Promise.all([getLiveEntries(), getLiveArticles()]);
  const counties: Counts = new Map();
  const sites: TrafficRow[] = [], wrecks: TrafficRow[] = [], knowledge: TrafficRow[] = [];
  for (const { slug, title, kind, region } of entries) {
    const count = pages.get(slug);
    if (!count || (kind !== "dive_site" && kind !== "wreck")) continue;
    const list = kind === "wreck" ? wrecks : sites;
    list.push({ slug, title, count });
    if (region.county) counties.set(region.county, (counties.get(region.county) ?? 0) + count);
  }
  for (const { slug, title } of articles) {
    const count = pages.get(slug);
    if (count) knowledge.push({ slug, title, count });
  }

  return <>
    {offline && <p role="status">Nye sidevisninger er midlertidig utilgjengelige.</p>}
    <section className="rounded-xl border border-border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-4 py-4 sm:px-6">
        <div>
          <span className="text-sm font-medium text-muted-foreground">Sidevisninger</span>
          <strong className="block text-3xl tabular-nums text-ink">{numbers.format(total)}</strong>
        </div>
        <a className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-link hover:bg-muted"
          href={`/?trafikk=1&fra=${range.from}&til=${range.to}`}>Vis varmekart</a>
      </div>
      <div className="px-4 py-5 sm:px-6">
        <TrafficTrend days={days} />
      </div>
    </section>
    <div className="mt-5 grid items-start gap-5 md:grid-cols-2">
      <Ranking title="Mest viste dykkesteder" rows={sites.sort(byCount).slice(0, 10)} />
      <Ranking title="Mest viste vrak" rows={wrecks.sort(byCount).slice(0, 10)} />
      <Ranking title="Områder på nettstedet" rows={ranked(areas)} />
      <Ranking title="Kjente trafikkilder" rows={ranked(referrals)} note="Bare visninger med kjent kilde fra GoatCounter." />
      <Ranking title="Dykkesteder og vrak etter fylke" rows={ranked(counties)} />
      <Ranking title="Mest viste artikler" rows={knowledge.sort(byCount).slice(0, 10)} />
    </div>
    <p className="mt-5 text-xs text-muted-foreground">
      {mtime && <>Hentet {time.format(mtime)} norsk tid. </>}Gjentatte visninger teller med.{" "}
      {range.to === new Date().toISOString().slice(0, 10) && "Dagens tall er foreløpige."}
    </p>
  </>;
}
