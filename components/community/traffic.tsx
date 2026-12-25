import { readFile, stat } from "node:fs/promises";
import { getLiveArticles, getLiveEntries } from "@/lib/content/live";
import { wikiHref } from "@/lib/wiki-namespaces";
import { sections } from "@/lib/traffic";
import { pageViews } from "@/lib/goatcounter";

const numbers = new Intl.NumberFormat("nb-NO");
const time = new Intl.DateTimeFormat("nb-NO", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Oslo" });
const date = (key: string) => `${key.slice(6)}.${key.slice(4, 6)}.${key.slice(0, 4)}`;
type Hit = { data: string; hits: { count: number } };
type Row = { title: string; count: number; slug?: string };

function ranked(counts: Map<string, number>) {
  return Array.from(counts, ([title, count]) => ({ title, count })).sort(byCount);
}

function byCount(a: Row, b: Row) {
  return b.count - a.count || a.title.localeCompare(b.title, "nb");
}

function Chart({ title, rows }: { title: string; rows: Row[] }) {
  const max = Math.max(1, ...rows.map(row => row.count));
  return <section className="min-w-0 rounded-xl border border-border bg-card p-5">
    <h2 className="mb-4 font-display text-xl font-bold text-ink">{title}</h2>
    {!rows.length && <p className="text-sm text-muted-foreground">Ingen registrerte forespørsler.</p>}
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

async function report() {
  const path = "/var/lib/dykkepedia-traffic/report.json";
  try {
    const { mtime } = await stat(path);
    const data = JSON.parse(await readFile(path, "utf8"));
    const days: Hit[] = data.visitors.data;
    const routes: Hit[] = data.requests.data;
    if (!days.length || !routes.length || !days.every(row => /^\d{8}$/.test(row.data)) ||
        ![...days, ...routes].every(row => Number.isSafeInteger(row.hits.count) && row.hits.count >= 0)) return null;
    const areas = new Map<string, number>();
    const pages = new Map<string, number>();
    for (const { data: key, hits } of routes) {
      const page = /^\/wiki\/([0-9a-f]+)$/.exec(key);
      const area = sections.get(page ? "/wiki" : key);
      if (!area) return null;
      areas.set(area, (areas.get(area) ?? 0) + hits.count);
      if (page) pages.set(page[1], hits.count);
    }
    return { mtime, days: days.sort((a, b) => b.data.localeCompare(a.data)), areas, pages };
  } catch {
    return null;
  }
}

type Report = NonNullable<Awaited<ReturnType<typeof report>>> & { referrals?: Map<string, number> };

export async function Traffic() {
  const logs = await report();
  const views = process.env.GOATCOUNTER_TOKEN ? await pageViews().catch(() => null) : null;
  const [entries, articles] = await Promise.all([getLiveEntries(), getLiveArticles()]);
  const breakdown = (data: Report | null, views = false) => {
    if (!data) return <p className="mt-3">Trafikktall er ikke tilgjengelige ennå.</p>;
    return <Breakdown data={data} views={views} entries={entries} articles={articles} />;
  };
  return <>
    {process.env.GOATCOUNTER_TOKEN && <>
      <h2 className="mt-8 font-display text-2xl font-bold text-ink">Sidevisninger siste sju dager</h2>
      {views?.days.length ? breakdown(views, true) :
        <p className="mt-3">{views ? "Ingen sidevisninger registrert ennå." : "Sidevisninger er midlertidig utilgjengelige."}</p>}
    </>}
    <details open={!views?.days.length} className="mt-8">
      <summary className="cursor-pointer font-display text-xl font-bold text-ink">Forespørsler til serveren</summary>
      {breakdown(logs)}
    </details>
  </>;
}

function Breakdown({ data, views, entries, articles }: {
  data: Report;
  views: boolean;
  entries: Awaited<ReturnType<typeof getLiveEntries>>;
  articles: Awaited<ReturnType<typeof getLiveArticles>>;
}) {
  const counties = new Map<string, number>();
  const sites: Row[] = [], wrecks: Row[] = [], knowledge: Row[] = [];
  const hits = (slug: string) => data.pages.get(Buffer.from(slug).toString("hex"));
  for (const { slug, title, kind, region } of entries) {
    const count = hits(slug);
    if (!count || (kind !== "dive_site" && kind !== "wreck")) continue;
    const list = kind === "wreck" ? wrecks : sites;
    list.push({ slug, title, count });
    if (region.county) counties.set(region.county, (counties.get(region.county) ?? 0) + count);
  }
  for (const { slug, title } of articles) {
    const count = hits(slug);
    if (count) knowledge.push({ slug, title, count });
  }
  const daily = data.days.map(row => ({ title: date(row.data), count: row.hits.count }));
  const sum = (rows: Row[]) => numbers.format(rows.reduce((n, row) => n + row.count, 0));
  return <>
    <p className="mt-2 text-sm text-muted-foreground">{daily[daily.length - 1].title} – {daily[0].title} (UTC) · Oppdatert {time.format(data.mtime)} norsk tid</p>
    <dl className="my-6 grid gap-4 rounded-xl bg-primary p-5 text-primary-foreground sm:grid-cols-3">
      {[[views ? "Sidevisninger" : "Forespørsler i alt", sum(daily)], ["Dykkesteder", sum(sites)], ["Vrak", sum(wrecks)]].map(([label, value]) =>
        <div key={label}><dt className="text-sm">{label}</dt><dd className="text-3xl font-bold tabular-nums">{value}</dd></div>)}
    </dl>
    <p className="mb-6 text-sm text-muted-foreground">{views ? "Vi teller sider som vises i nettleseren. Gjentatte visninger teller med. Kjente roboter og forhåndslasting filtreres bort." : "Tallene viser vellykkede forespørsler til utvalgte sider. Roboter, forhåndslasting og gjentatte besøk teller med. Første og siste dag kan være ufullstendige."}</p>
    <div className="grid items-start gap-5 md:grid-cols-2">
      <Chart title="Mest viste dykkesteder" rows={sites.sort(byCount).slice(0, 10)} />
      <Chart title="Mest viste vrak" rows={wrecks.sort(byCount).slice(0, 10)} />
      <Chart title="Dykkesteder og vrak etter fylke" rows={ranked(counties)} />
      <Chart title="Mest viste artikler" rows={knowledge.sort(byCount).slice(0, 10)} />
      <Chart title={views ? "Sidevisninger per dag (UTC)" : "Forespørsler per dag (UTC)"} rows={daily} />
      {data.referrals && <Chart title="Kjente trafikkilder" rows={ranked(data.referrals)} />}
      <Chart title="Områder på nettstedet" rows={ranked(data.areas)} />
    </div>
  </>;
}
