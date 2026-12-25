import { sections, referral, sources } from "@/lib/traffic";

async function api(endpoint: string, body?: object) {
  const token = process.env.GOATCOUNTER_TOKEN;
  if (!token) throw new Error("GoatCounter is disabled");
  const result = await fetch("http://127.0.0.1:3187/api/v0/" + endpoint, {
    method: body ? "POST" : "GET",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(2000),
  });
  if (!result.ok) throw new Error("GoatCounter HTTP " + result.status);
  return result;
}

export function countView(path: string, source?: string) {
  const ref = source && sources.has(source) ? "https://" + source + "/" : undefined;
  return api("count", { no_sessions: true, hits: [{ path, ref }] });
}

type Hit = { path: string; count: number; stats: { day: string; daily: number }[] };

export async function pageViews() {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - 6);
  const query = "start=" + encodeURIComponent(start.toISOString());
  const [hits, refs] = await Promise.all([
    api("stats/hits?limit=5000&daily=true&" + query).then(r => r.json()),
    api("stats/toprefs?limit=50&" + query).then(r => r.json()),
  ]);
  if (hits.more) throw new Error("Incomplete GoatCounter report");
  const areas = new Map<string, number>(), pages = new Map<string, number>();
  const daily = new Map<string, number>(), referrals = new Map<string, number>();
  for (const hit of hits.hits as Hit[]) {
    const wiki = hit.path.startsWith("/wiki/");
    const area = sections.get(wiki ? "/wiki" : hit.path);
    if (!area) continue;
    areas.set(area, (areas.get(area) ?? 0) + hit.count);
    if (wiki) pages.set(Buffer.from(hit.path.slice(6)).toString("hex"), hit.count);
    for (const { day, daily: n } of hit.stats) daily.set(day, (daily.get(day) ?? 0) + n);
  }
  for (const { name, count } of refs.stats) {
    const label = sources.get(referral(name) ?? "") ?? [...sources.values()].find(value => value === name);
    if (label) referrals.set(label, (referrals.get(label) ?? 0) + count);
  }
  const days = [...daily].sort(([a], [b]) => b.localeCompare(a)).map(([day, count]) =>
    ({ data: day.replaceAll("-", ""), hits: { count } }));
  return { days, areas, pages, referrals, mtime: new Date() };
}
