import { firstMeasuredDay, type TrafficRange } from "@/lib/traffic-range";
import { trafficHistory } from "@/lib/traffic-history";
import { pageViews } from "@/lib/goatcounter";

type Counts = Map<string, number>;

function merge(maps: Counts[]) {
  const counts: Counts = new Map();
  for (const map of maps) {
    for (const [key, n] of map) counts.set(key, (counts.get(key) ?? 0) + n);
  }
  return counts;
}

export async function trafficReport(range: TrafficRange) {
  const [live, nginx, archive] = await Promise.all([
    range.to < firstMeasuredDay ? null : pageViews({ ...range, from: range.from < firstMeasuredDay ? firstMeasuredDay : range.from }).catch(() => null),
    trafficHistory(range, "nginx"),
    trafficHistory(range, "mediawiki"),
  ]);
  const reports = [archive, nginx, live].filter(report => report !== null);
  const daily = merge(reports.map(report => new Map(report.days.map(row => [row.day, row.count]))));
  return {
    days: [...daily].sort(([a], [b]) => a.localeCompare(b)).map(([day, count]) => ({ day, count })),
    areas: merge(reports.map(report => report.areas)),
    pages: merge(reports.map(report => report.pages)),
    referrals: live?.referrals ?? new Map<string, number>(),
    mtime: live?.mtime,
    offline: range.to >= firstMeasuredDay && !live,
  };
}
