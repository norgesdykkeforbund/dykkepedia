"use client";

import { defineChart, lineY, ruleX } from "@tanstack/charts";
import { Chart } from "@tanstack/charts/react";
import { scalePoint } from "@tanstack/charts/scales/point";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";
import { firstMeasuredDay } from "@/lib/traffic-range";

const numbers = new Intl.NumberFormat("nb-NO");
const date = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", timeZone: "UTC" });
export type TrafficDay = { day: string; measured: number | null; estimate: number | null };

export function TrafficTrend({ days, mode }: { days: TrafficDay[]; mode: "all" | "measured" | "estimate" }) {
  const measured = mode !== "estimate";
  const estimate = mode !== "measured";
  const rows = days.filter(row => mode === "all" || row[mode] !== null).map(row => ({
    ...row, title: date.format(new Date(row.day)),
  }));
  const peak = Math.max(1, ...rows.map(row => Math.max(measured ? row.measured ?? 0 : 0, estimate ? row.estimate ?? 0 : 0)));
  const switchDay = rows.filter(row => mode === "all" && row.day === firstMeasuredDay);
  const series = { x: "title", strokeWidth: 2.6 } as const;
  const definition = defineChart({
    marks: [
      ruleX(switchDay, { x: "title", stroke: "#64748b", strokeDasharray: "3 4" }),
      lineY(estimate ? rows : [], { ...series, points: rows.filter(row => row.estimate !== null).length <= 31, id: "Anslag", y: "estimate", stroke: "#087f83", strokeDasharray: "6 5" }),
      lineY(measured ? rows : [], { ...series, points: rows.filter(row => row.measured !== null).length <= 31, id: "Målt", y: "measured", stroke: "#2563eb" }),
    ],
    scales: {
      x: { scale: scalePoint<string>().domain(rows.map(row => row.title)).padding(0.25), axis: { ticks: { size: 0, spacing: 65 } } },
      y: {
        scale: scaleLinear().domain([0, peak]), nice: true, grid: true,
        axis: { ticks: { count: Math.min(5, peak), size: 0, format: (n: number) => Number.isInteger(n) ? numbers.format(n) : "" } },
      },
    },
    tooltip: { use: tooltip, content: points => ({
      title: points[0]?.xValue, rows: points.map(p => ({ label: p.markId, value: numbers.format(p.yValue), color: p.color })),
    }) },
  });
  const value = (n: number | null) => n === null ? "–" : numbers.format(n);
  return <>
    <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2">
      <h2 className="mr-auto font-display text-lg font-bold text-ink">Sidevisninger per dag</h2>
      {measured && <span className="flex items-center gap-2 text-sm"><span className="w-6 border-t-[3px] border-blue-600" />Målt</span>}
      {estimate && <span className="flex items-center gap-2 text-sm"><span className="w-6 border-t-[3px] border-dashed border-teal-700" />Anslag</span>}
    </div>
    <Chart definition={definition} height={260} initialWidth={900} ariaLabel="Sidevisninger per dag (UTC)" />
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer font-medium text-link">Vis tall</summary>
      <table className="mt-2 w-full text-right tabular-nums">
        <thead><tr><th className="text-left">Dato (UTC)</th>{measured && <th>Målt</th>}{estimate && <th>Anslag</th>}</tr></thead>
        <tbody>{rows.map(row => <tr className="border-t border-border" key={row.day}>
          <th scope="row" className="py-1 text-left font-normal">{row.title}</th>
          {measured && <td>{value(row.measured)}</td>}{estimate && <td>{value(row.estimate)}</td>}
        </tr>)}</tbody>
      </table>
    </details>
  </>;
}
