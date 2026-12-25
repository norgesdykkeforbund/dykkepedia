export const firstMeasuredDay = "2026-12-25";
export type TrafficQuery = { fra?: string | string[]; til?: string | string[]; dager?: string | string[] };
export type TrafficRange = { from: string; to: string };

export const periods = [1, 7, 30, 90] as const;

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

export function trafficRange(query: TrafficQuery = {}, now = new Date()) {
  const daysAgo = (n: number) => new Date(+now - n * 86400000).toISOString().slice(0, 10);
  const today = daysAgo(0);
  const earliest = daysAgo(89);
  const preset = periods.find(n => String(n) === (query.dager ?? "7"));
  const custom = query.fra !== undefined || query.til !== undefined;
  const from = custom ? query.fra : daysAgo((preset ?? 7) - 1);
  const to = custom ? query.til : today;
  const valid = (custom ? query.dager === undefined : !!preset) && validDate(from) && validDate(to)
    && earliest <= from && from <= to && to <= today;
  return { today, earliest, preset: custom ? undefined : preset, range: valid ? { from, to } : null };
}
