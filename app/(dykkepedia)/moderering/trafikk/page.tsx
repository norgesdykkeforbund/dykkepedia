import { periods, trafficRange, type TrafficQuery } from "@/lib/traffic-range";
import type { Metadata } from "next";
import Link from "@/components/hover-prefetch-link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Traffic } from "@/components/community/traffic";
import { accountsEnabled } from "@/lib/accounts/enabled";
import { session, sessionCookie } from "@/lib/accounts/session";

export const metadata: Metadata = { title: "Trafikk", robots: { index: false, follow: false } };

export default async function TrafficPage({ searchParams }: { searchParams: Promise<TrafficQuery> }) {
  if (!accountsEnabled) notFound();
  const user = await session((await cookies()).get(sessionCookie)?.value);
  if (!user) redirect("/konto");
  if (!user.admin) notFound();
  const { today, earliest, preset, range } = trafficRange(await searchParams);
  const field = "mt-1 block min-w-0 w-full rounded-lg border border-border bg-card px-2 py-2 text-base";
  return <main id="innhold" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
    <Link className="text-sm text-link underline" href="/moderering">Tilbake til moderering</Link>
    <div className="my-5 flex flex-wrap items-center justify-between gap-4">
      <h1 className="font-display text-4xl font-bold text-ink">Trafikk</h1>
      <nav aria-label="Periode" className="inline-flex rounded-lg border border-border bg-card p-1">
        {periods.map(days => <a key={days} href={`/moderering/trafikk?dager=${days}`}
          aria-current={preset === days ? "page" : undefined}
          className="rounded-md px-2 py-2 text-sm font-medium text-muted-foreground hover:bg-muted aria-[current=page]:bg-blue-50 aria-[current=page]:text-blue-800 sm:px-4">
          {days === 1 ? "I dag" : `${days} dager`}
        </a>)}
      </nav>
    </div>
    <form method="get" className="mb-5 grid grid-cols-2 items-end gap-3 text-sm font-medium sm:flex sm:justify-end">
      <label className="min-w-0">Fra (UTC)
        <input className={field} type="date" name="fra" required min={earliest} max={today} defaultValue={range?.from} />
      </label>
      <label className="min-w-0">Til (UTC)
        <input className={field} type="date" name="til" required min={earliest} max={today} defaultValue={range?.to} />
      </label>
      <button className="col-span-2 rounded-lg bg-primary px-5 py-2.5 font-semibold text-white">Vis periode</button>
    </form>
    {range ? <Traffic range={range} /> : <p role="alert">Velg en periode innenfor de siste 90 dagene. Startdatoen kan ikke være etter sluttdatoen.</p>}
  </main>;
}
