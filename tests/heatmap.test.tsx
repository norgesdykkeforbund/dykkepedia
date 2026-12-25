import { fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { heatColors, heatGradient, heatIntensity, heatRadius, heatTicks } from "@/components/map/heat-scale";
import { HeatmapPeriod } from "@/components/map/heatmap-period";
import { usePopularity } from "@/components/map/use-popularity";
import { trafficRange } from "@/lib/traffic-range";

afterEach(() => vi.unstubAllGlobals());

it("changes heatmap dates and rejects reversed periods", () => {
  const change = vi.fn();
  const { earliest, today } = trafficRange();
  render(<HeatmapPeriod range={{ from: earliest, to: today }} onChange={change} />);
  fireEvent.click(screen.getByText("Velg periode"));
  fireEvent.click(screen.getByText("30 dager"));
  expect(change).toHaveBeenCalledWith(trafficRange({ dager: "30" }).range);
  fireEvent.click(screen.getByText("Velg periode"));
  fireEvent.change(screen.getByLabelText("Fra (UTC)"), { target: { value: today } });
  fireEvent.change(screen.getByLabelText("Til (UTC)"), { target: { value: earliest } });
  fireEvent.click(screen.getByText("Vis periode"));
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(change).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText("Til (UTC)"), { target: { value: today } });
  fireEvent.click(screen.getByText("Vis periode"));
  expect(change).toHaveBeenLastCalledWith({ from: today, to: today });
});

it("never fetches counts for regular members and clears labels on logout", async () => {
  let admin = false;
  const request = vi.fn(async (url: string) => Response.json(url.includes("konto")
    ? { admin } : { range: trafficRange().range, views: [["Spring", 23]] }));
  vi.stubGlobal("fetch", request);
  const { result } = renderHook(() => usePopularity(new URLSearchParams("trafikk=1")));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  expect(request.mock.calls[0][0]).toBe("/api/konto?status");
  expect(result.current.label("Spring")).toBeUndefined();
  admin = true;
  fireEvent(window, new Event("account-change"));
  await waitFor(() => expect(result.current.label("Spring")).toBe("23 sidevisninger"));
  admin = false;
  fireEvent(window, new Event("account-change"));
  await waitFor(() => expect(result.current.counts).toBeUndefined());
  expect(result.current.label("Spring")).toBeUndefined();
});

it("aligns the relative magma gradient with the numeric legend", () => {
  expect(heatGradient).toContain("linear-gradient");
  const colors = heatGradient.match(/#[0-9a-f]{6}/g);
  expect(colors).toHaveLength(9);
  expect(heatTicks).toEqual([0, 25, 50, 75, 100]);
  heatTicks.forEach((tick, i) => {
    expect(heatColors[3 + 4 * i]).toBeCloseTo((tick / 100) ** 2);
    expect(String(heatColors[4 + 4 * i]).slice(0, 7)).toBe(colors![2 * i]);
  });
  expect(String(heatColors[4]).endsWith("00")).toBe(true);
});

it("normalizes nearby views at each zoom and preserves relative colors across volume changes", () => {
  const sites = [{ lat: 60, lon: 5, count: 100 }, { lat: 60, lon: 5.01, count: 200 }];
  const stops = heatIntensity(sites).slice(3).map(Number);
  const doubled = heatIntensity(sites.map(p => ({ ...p, count: p.count * 2 }))).slice(3).map(Number);
  const radius = heatRadius.slice(3).map(Number);
  const coefficient = Math.sqrt(2 * Math.PI);
  expect(stops[1] * 300 / coefficient).toBeCloseTo(1);
  expect(stops.at(-1)! * 200 / coefficient).toBeCloseTo(1);
  for (let i = 1; i < stops.length; i += 2) {
    expect(stops[i]).toBeCloseTo(2 * doubled[i]);
    expect(stops[i - 1]).toBe(radius[i - 1]);
    if (i > 1) expect(stops[i]).toBeGreaterThanOrEqual(stops[i - 2]);
  }
});
