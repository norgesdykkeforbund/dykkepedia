"use client";

import { useState } from "react";
import { wikiHref } from "@/lib/wiki-namespaces";
import { TrafficTrend, type TrafficDay } from "./traffic-chart";

export type TrafficRow = { title: string; count: number; slug?: string };
type Report = Record<"sites" | "wrecks" | "articles" | "counties" | "areas", TrafficRow[]>;
const modes = ["all", "measured", "estimate"] as const;
type Mode = typeof modes[number];
const labels = { all: "Totalt inkl. anslag", measured: "Målt", estimate: "Anslag" };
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

export function TrafficDashboard({ days, reports, referrals }: {
  days: TrafficDay[]; reports: Record<Mode, Report | null>; referrals: TrafficRow[];
}) {
  const [mode, setMode] = useState<Mode>(reports.all ? "all" : reports.measured ? "measured" : "estimate");
  const report = reports[mode] ?? reports.all ?? reports.measured ?? reports.estimate;
  if (!report) return null;
  const measured = days.reduce((sum, row) => sum + (row.measured ?? 0), 0);
  const estimate = days.reduce((sum, row) => sum + (row.estimate ?? 0), 0);
  const totals = { all: measured + estimate, measured, estimate };
  return <>
    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="flex border-b border-border" role="group" aria-label="Visninger">
        {modes.filter(key => reports[key]).map(key => <button type="button" key={key}
          aria-pressed={mode === key} onClick={() => setMode(key)}
          className="min-w-0 flex-1 border-t-[3px] border-transparent px-2 py-4 text-left text-muted-foreground hover:bg-muted focus-visible:outline-offset-[-4px] aria-pressed:border-blue-600 aria-pressed:bg-blue-50/60 aria-pressed:text-blue-800 sm:max-w-56 sm:px-6">
          <span className="block text-xs font-medium sm:text-sm">{labels[key]}</span>
          <span className="mt-1 block text-xl font-semibold tabular-nums tracking-tight sm:text-3xl">{numbers.format(totals[key])}</span>
        </button>)}
      </div>
      <div className="px-4 py-5 sm:px-6">
        <TrafficTrend days={days} mode={mode} />
        {reports.estimate && <p className="mt-4 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
          Målingen startet 25. desember 2026 kl. 12.38 UTC. Tidligere tall er anslag fra serverlogger og kan inkludere roboter og forhåndslasting. Rangeringene omfatter bare sider vi kan koble til dagens wiki.
        </p>}
      </div>
    </section>
    <div className="mt-5 grid items-start gap-5 md:grid-cols-2">
      <Ranking title="Mest viste dykkesteder" rows={report.sites} />
      <Ranking title="Mest viste vrak" rows={report.wrecks} />
      <Ranking title="Områder på nettstedet" rows={report.areas} />
      <Ranking title="Kjente trafikkilder" rows={mode === "estimate" ? [] : referrals}
        note={mode === "estimate" ? "Anslagene inneholder ikke trafikkilder." : "Bare målte visninger med kjent kilde."} />
      <Ranking title="Dykkesteder og vrak etter fylke" rows={report.counties} />
      <Ranking title="Mest viste artikler" rows={report.articles} />
    </div>
  </>;
}
