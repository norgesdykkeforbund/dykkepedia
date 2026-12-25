import { readFile } from "node:fs/promises";
import { sections } from "@/lib/traffic";
import type { TrafficRange } from "@/lib/traffic-range";

export const firstMeasuredDay = "2026-12-25";
export const lastArchiveDay = "2026-12-22";

export function historicalCounts(raw: string, range: TrafficRange) {
  const counts: Record<string, Record<string, number>> = JSON.parse(raw);
  const areas = new Map<string, number>(), pages = new Map<string, number>();
  const days: { day: string; count: number }[] = [];
  for (const day of Object.keys(counts).sort()) {
    if (day < range.from || day > range.to || day > firstMeasuredDay) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day))) throw new Error("Invalid traffic date");
    let count = 0;
    for (const [key, n] of Object.entries(counts[day])) {
      const wiki = /^\/wiki\/((?:[0-9a-f]{2})+)$/.exec(key);
      const area = sections.get(wiki ? "/wiki" : key);
      if (!area || !Number.isSafeInteger(n) || n <= 0) throw new Error("Invalid traffic count");
      if (wiki) {
        const slug = Buffer.from(wiki[1], "hex").toString();
        pages.set(slug, (pages.get(slug) ?? 0) + n);
      }
      areas.set(area, (areas.get(area) ?? 0) + n);
      count += n;
    }
    if (count) days.push({ day, count });
  }
  return days.length ? { days, areas, pages } : null;
}

export async function trafficHistory(range: TrafficRange, source: "nginx" | "mediawiki") {
  if (range.from > (source === "nginx" ? firstMeasuredDay : lastArchiveDay)) return null;
  try {
    const raw = await readFile(`/var/lib/dykkepedia-traffic/${source}.json`, "utf8");
    return historicalCounts(raw, range);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") console.error("Could not load traffic history", source);
    return null;
  }
}
