import { firstMeasuredDay, type TrafficRange } from "@/lib/traffic-range";
import { trafficHistory } from "@/lib/traffic-history";
import { getLiveArticles, getLiveEntries } from "@/lib/content/live";
import { pageViews } from "@/lib/goatcounter";
import { TrafficDashboard, type TrafficRow } from "./traffic-dashboard";

const time = new Intl.DateTimeFormat("nb-NO", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Oslo" });
type Counts = Map<string, number>;
type Report = NonNullable<Awaited<ReturnType<typeof trafficHistory>>>;

function merge(...maps: Counts[]) {
  const counts: Counts = new Map();
  for (const map of maps) {
    for (const [key, n] of map) counts.set(key, (counts.get(key) ?? 0) + n);
  }
  return counts;
}

function ranked(counts: Counts) {
  return Array.from(counts, ([title, count]) => ({ title, count })).sort(byCount);
}

function byCount(a: TrafficRow, b: TrafficRow) {
  return b.count - a.count || a.title.localeCompare(b.title, "nb");
}

export async function Traffic({ range }: { range: TrafficRange }) {
  const [measured, nginx, archive] = await Promise.all([
    range.to < firstMeasuredDay ? null : pageViews({ ...range, from: range.from < firstMeasuredDay ? firstMeasuredDay : range.from }).catch(() => null),
    trafficHistory(range, "nginx"),
    trafficHistory(range, "mediawiki"),
  ]);
  const live = measured?.days.length ? measured : null;
  const history = [archive, nginx].filter((item): item is Report => !!item);
  const offline = range.to >= firstMeasuredDay && !measured;
  if (!live && !history.length) return <p className="mt-3">{offline ? "Sidevisninger er midlertidig utilgjengelige." : "Ingen sidevisninger i denne perioden."}</p>;

  const [entries, articles] = await Promise.all([getLiveEntries(), getLiveArticles()]);
  function summarize(reports: Report[]) {
    const pages = merge(...reports.map(report => report.pages));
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
    return {
      areas: ranked(merge(...reports.map(report => report.areas))),
      counties: ranked(counties), sites: sites.sort(byCount).slice(0, 10),
      wrecks: wrecks.sort(byCount).slice(0, 10), articles: knowledge.sort(byCount).slice(0, 10),
    };
  }

  const estimates = merge(...history.map(report => new Map(report.days.map(row => [row.day, row.count]))));
  const views = new Map(live?.days.map(row => [row.day, row.count]));
  const days = [...new Set([...estimates.keys(), ...views.keys()])].sort().map(day => ({
    day, estimate: estimates.get(day) ?? null, measured: views.get(day) ?? null,
  }));

  return <>
    {offline && <p role="status">Målte visninger er midlertidig utilgjengelige.</p>}
    <TrafficDashboard key={range.from + range.to} days={days} referrals={live ? ranked(live.referrals) : []}
      reports={{
        all: live && history.length ? summarize([...history, live]) : null,
        measured: live ? summarize([live]) : null,
        estimate: history.length ? summarize(history) : null,
      }} />
    <p className="mt-5 text-xs text-muted-foreground">
      {live && <>Hentet {time.format(live.mtime)} norsk tid. Gjentatte visninger teller med. </>}
      {range.to === new Date().toISOString().slice(0, 10) && "Dagens tall er foreløpige."}
    </p>
  </>;
}
