"use client";

import { defineChart, lineY, ruleX } from "@tanstack/charts";
import { Chart } from "@tanstack/charts/react";
import { scalePoint } from "@tanstack/charts/scales/point";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";
import { firstMeasuredDay } from "@/lib/traffic-range";

const numbers = new Intl.NumberFormat("nb-NO");
const date = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", timeZone: "UTC" });

export function TrafficTrend({ days }: { days: { day: string; count: number }[] }) {
  const rows = days.map(row => ({ ...row, title: date.format(new Date(row.day)) }));
  const peak = Math.max(1, ...rows.map(row => row.count));
  const change = rows.filter(row => row.day === firstMeasuredDay);
  const definition = defineChart({
    marks: [
      ruleX(change, { x: "title", stroke: "#64748b", strokeWidth: 2 }),
      lineY(rows, { x: "title", y: "count", id: "Sidevisninger", stroke: "#2563eb", strokeWidth: 2.6, points: rows.length <= 31 }),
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
  return <>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-display text-lg font-bold text-ink">Sidevisninger per dag</h2>
      {change.length > 0 && <span className="border-l-2 border-slate-500 pl-2 text-sm">25. des. 2026 · GoatCounter tatt i bruk</span>}
    </div>
    <Chart definition={definition} height={260} initialWidth={900} ariaLabel="Sidevisninger per dag (UTC)" />
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer font-medium text-link">Vis tall</summary>
      <table className="mt-2 w-full text-right tabular-nums">
        <thead><tr><th className="text-left">Dato (UTC)</th><th>Sidevisninger</th></tr></thead>
        <tbody>{rows.map(row => <tr className="border-t border-border" key={row.day}>
          <th scope="row" className="py-1 text-left font-normal">{row.title}</th>
          <td>{numbers.format(row.count)}</td>
        </tr>)}</tbody>
      </table>
    </details>
  </>;
}
