"use client";

import { barX, barY, defineChart } from "@tanstack/charts";
import { Chart } from "@tanstack/charts/react";
import { scaleBand } from "@tanstack/charts/scales/band";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";

const numbers = new Intl.NumberFormat("nb-NO");
type Row = { title: string; count: number };

export function TrafficChart({ title, rows, horizontal = false }: { title: string; rows: Row[]; horizontal?: boolean }) {
  const peak = Math.max(1, ...rows.map(row => row.count));
  const values = {
    scale: scaleLinear().domain([0, peak]),
    nice: true,
    grid: true,
    axis: { ticks: { count: Math.min(4, peak), size: 0, format: (n: number) => Number.isInteger(n) ? numbers.format(n) : "" } },
  };
  const categories = { scale: () => scaleBand<string>().padding(0.28), axis: { ticks: { size: 0 } } };
  const props = {
    ariaLabel: title,
    ariaDescription: rows.map(row => row.title + " " + numbers.format(row.count)).join(", "),
    height: 208,
    initialWidth: 400,
  };
  return <section className="min-w-0 rounded-xl border border-border bg-card p-5">
    <h2 className="mb-4 font-display text-xl font-bold text-ink">{title}</h2>
    {horizontal ? <Chart {...props} definition={defineChart({
      marks: [barX(rows, { x: "count", y: "title", fill: "#007c87", radius: 4, maxThickness: 26 })],
      scales: { x: values, y: categories },
      tooltip: { use: tooltip, content: points => ({ rows: points.map(p => ({ label: p.yValue, value: numbers.format(p.xValue) })) }) },
    })} /> : <Chart {...props} definition={defineChart({
      marks: [barY(rows, { x: "title", y: "count", fill: "#194f87", radius: 4, maxThickness: 38 })],
      scales: { x: categories, y: values },
      tooltip: { use: tooltip, content: points => ({ rows: points.map(p => ({ label: p.xValue, value: numbers.format(p.yValue) })) }) },
    })} />}
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer font-medium text-link">Vis tall</summary>
      <table className="mt-2 w-full tabular-nums" aria-label={title}>
        <tbody>{rows.map(row => <tr className="border-t border-border" key={row.title}>
          <th scope="row" className="py-1 text-left font-normal">{row.title}</th>
          <td className="text-right">{numbers.format(row.count)}</td>
        </tr>)}</tbody>
      </table>
    </details>
  </section>;
}
