import { firstMeasuredDay, trafficHistory } from "@/lib/traffic-history";
import type { TrafficRange } from "@/lib/traffic-range";
import { TrafficChart } from "./traffic-chart";
import { getLiveArticles, getLiveEntries } from "@/lib/content/live";
import { wikiHref } from "@/lib/wiki-namespaces";
import { pageViews } from "@/lib/goatcounter";

const numbers = new Intl.NumberFormat("nb-NO");
const time = new Intl.DateTimeFormat("nb-NO", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Oslo" });
const date = new Intl.DateTimeFormat("nb-NO", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
type Row = { title: string; count: number; slug?: string };

function ranked(counts: Map<string, number>) {
  return Array.from(counts, ([title, count]) => ({ title, count })).sort(byCount);
}

function byCount(a: Row, b: Row) {
  return b.count - a.count || a.title.localeCompare(b.title, "nb");
}

function Ranking({ title, rows }: { title: string; rows: Row[] }) {
  const max = Math.max(1, ...rows.map(row => row.count));
  return <section className="min-w-0 rounded-xl border border-border bg-card p-5">
    <h2 className="mb-4 font-display text-xl font-bold text-ink">{title}</h2>
    {!rows.length && <p className="text-sm text-muted-foreground">Ingen registrerte visninger.</p>}
    <ol className="space-y-3">
      {rows.map(row => (
        <li key={row.slug ?? row.title} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-sm">
          {row.slug ? <a className="break-words text-link hover:underline" href={wikiHref(row.slug)}>{row.title}</a> : <span>{row.title}</span>}
          <span className="font-semibold tabular-nums">{numbers.format(row.count)}</span>
          <div aria-hidden className="col-span-2 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${100 * row.count / max}%` }} />
          </div>
        </li>
      ))}
    </ol>
  </section>;
}

export async function Traffic({ range }: { range: TrafficRange }) {
  const [measured, nginx, archive] = await Promise.all([
    range.to < firstMeasuredDay ? null : pageViews({ ...range, from: range.from < firstMeasuredDay ? firstMeasuredDay : range.from }).catch(() => null),
    trafficHistory(range, "nginx"),
    trafficHistory(range, "mediawiki"),
  ]);
  const [entries, articles] = await Promise.all([getLiveEntries(), getLiveArticles()]);
  const live = measured?.days.length ? measured : null;
  const history = [{ source: "Dykkepedia", data: nginx }, { source: "MediaWiki", data: archive }];
  return <>
    {range.from <= firstMeasuredDay && <p className="my-4 rounded-lg bg-band p-4 text-sm text-ink">
      Måling av sidevisninger startet 25. desember 2026 kl. 12.38 UTC. Eldre tall er anslag fra serverlogger og kan inkludere roboter og forhåndslasting. De vises separat.
    </p>}
    {live && <>
      <p className="mt-2 text-sm text-muted-foreground">Hentet {time.format(live.mtime)} norsk tid</p>
      <Breakdown data={live} entries={entries} articles={articles} />
      <p className="mt-6 text-sm text-muted-foreground">Gjentatte visninger teller med. Vi filtrerer bort kjente roboter og forhåndslasting.{range.to === live.mtime.toISOString().slice(0, 10) && " Dagens tall er foreløpige."}</p>
    </>}
    {range.to >= firstMeasuredDay && !measured && <p className="mt-3">Sidevisninger er midlertidig utilgjengelige.</p>}
    {!live && !nginx && !archive && (measured || range.to < firstMeasuredDay) && <p className="mt-3">Ingen sidevisninger i denne perioden.</p>}
    {history.map(({ source, data }) => data && (
      <details key={source} open={!live} className="mt-6 border-t border-border pt-4">
        <summary className="cursor-pointer font-display text-lg font-bold text-ink">
          Historisk anslag · {source} · {date.format(new Date(data.days[0].day))} – {date.format(new Date(data.days[data.days.length - 1].day))} · {sum(data.days)} forespørsler
        </summary>
        <p className="mt-2 text-sm text-muted-foreground">Første og siste dag kan være ufullstendige. Rangeringene viser bare sider som kan kobles til dagens wiki.</p>
        <Breakdown data={data} entries={entries} articles={articles} />
      </details>
    ))}
  </>;
}

const sum = (rows: { count: number }[]) => numbers.format(rows.reduce((n, row) => n + row.count, 0));

function Breakdown({ data, entries, articles }: {
  data: NonNullable<Awaited<ReturnType<typeof trafficHistory>>> & { referrals?: Map<string, number> };
  entries: Awaited<ReturnType<typeof getLiveEntries>>;
  articles: Awaited<ReturnType<typeof getLiveArticles>>;
}) {
  const counties = new Map<string, number>();
  const sites: Row[] = [], wrecks: Row[] = [], knowledge: Row[] = [];
  for (const { slug, title, kind, region } of entries) {
    const count = data.pages.get(slug);
    if (!count || (kind !== "dive_site" && kind !== "wreck")) continue;
    const list = kind === "wreck" ? wrecks : sites;
    list.push({ slug, title, count });
    if (region.county) counties.set(region.county, (counties.get(region.county) ?? 0) + count);
  }
  for (const { slug, title } of articles) {
    const count = data.pages.get(slug);
    if (count) knowledge.push({ slug, title, count });
  }
  const daily = data.days.map(row => ({ title: date.format(new Date(row.day)), count: row.count }));
  return <>
    <dl className="my-6 grid grid-cols-3 gap-2 rounded-xl bg-primary px-3 py-5 text-primary-foreground sm:px-6">
      {[[data.referrals ? "Sidevisninger" : "Anslag", sum(daily)], ["Dykkesteder", sum(sites)], ["Vrak", sum(wrecks)]].map(([label, value]) =>
        <div key={label}><dt className="text-xs sm:text-sm">{label}</dt><dd className="text-xl font-bold tabular-nums sm:text-3xl">{value}</dd></div>)}
    </dl>
    <div className="grid items-start gap-5 md:grid-cols-2">
      <TrafficChart title={data.referrals ? "Sidevisninger per dag (UTC)" : "Anslag per dag (UTC)"} rows={daily} />
      <TrafficChart title="Områder på nettstedet" rows={ranked(data.areas)} horizontal />
      <Ranking title="Mest viste dykkesteder" rows={sites.sort(byCount).slice(0, 10)} />
      <Ranking title="Mest viste vrak" rows={wrecks.sort(byCount).slice(0, 10)} />
      <Ranking title="Dykkesteder og vrak etter fylke" rows={ranked(counties)} />
      <Ranking title="Mest viste artikler" rows={knowledge.sort(byCount).slice(0, 10)} />
      {data.referrals && <Ranking title="Kjente trafikkilder" rows={ranked(data.referrals)} />}
    </div>
  </>;
}
