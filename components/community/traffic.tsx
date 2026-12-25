import { readFile, stat } from "node:fs/promises";

const sections = new Map([
  ["/", "Kart"], ["/wiki", "Wiki"], ["/oversikt", "Oversikt"],
  ["/sok", "Søk"], ["/bilder", "Bilder"], ["/siste-endringer", "Siste endringer"], ["/om", "Om"],
]);
const numbers = new Intl.NumberFormat("nb-NO");
const time = new Intl.DateTimeFormat("nb-NO", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Oslo" });

type Hit = { data: string; hits: { count: number } };

function bars(title: string, items: Hit[], label: (key: string) => string | undefined) {
  const max = Math.max(1, ...items.map(item => item.hits.count));
  return <div>
    <h3 className="mb-3 font-semibold text-ink">{title}</h3>
    <dl className="space-y-3">
      {items.map(({ data, hits }) => (
        <div key={data} className="grid grid-cols-[1fr_auto] gap-1 text-sm">
          <dt>{label(data)}</dt>
          <dd className="font-semibold tabular-nums">{numbers.format(hits.count)}</dd>
          <div aria-hidden className="col-span-2 h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${100 * hits.count / max}%` }} />
          </div>
        </div>
      ))}
    </dl>
  </div>;
}

async function report() {
  const path = "/var/lib/dykkepedia-traffic/report.json";
  try {
    const { mtime } = await stat(path);
    const data = JSON.parse(await readFile(path, "utf8"));
    const days: Hit[] = data.visitors.data;
    const routes: Hit[] = data.requests.data;
    if (!days.length || !routes.length || !days.every(row => /^\d{8}$/.test(row.data)) ||
        !routes.every(row => sections.has(row.data)) ||
        ![...days, ...routes].every(row => Number.isSafeInteger(row.hits.count) && row.hits.count >= 0)) return null;
    return { mtime, days: days.sort((a, b) => b.data.localeCompare(a.data)), routes };
  } catch {
    return null;
  }
}

export async function Traffic() {
  const data = await report();
  return <details className="mt-6 rounded-xl border border-border bg-card p-4">
    <summary className="cursor-pointer font-display text-xl font-bold text-ink">Trafikk</summary>
    {data ? <>
      <p className="mt-4 text-2xl font-bold tabular-nums">{numbers.format(data.days.reduce((sum, row) => sum + row.hits.count, 0))} forespørsler</p>
      <p className="mt-1 text-sm text-muted-foreground">Oppdatert {time.format(data.mtime)}. Viser vellykkede forespørsler til utvalgte sider, inkludert roboter og forhåndslasting. Samme besøk kan telles flere ganger.</p>
      <div className="mt-6 grid gap-8 sm:grid-cols-2">
        {bars("Per dag (UTC)", data.days, key => `${key.slice(6)}.${key.slice(4, 6)}.${key.slice(0, 4)}`)}
        {bars("Etter område", data.routes, key => sections.get(key))}
      </div>
    </> : <p className="mt-3">Trafikktall er ikke tilgjengelige ennå.</p>}
  </details>;
}
