import { fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { heatColors, heatGradient, heatIntensity, heatTicks } from "@/components/map/layers";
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

it("keeps the blended magma ramp aligned with the numeric legend", () => {
  expect(heatGradient).toContain("linear-gradient");
  const colors = heatGradient.match(/#[0-9a-f]{6}/g);
  expect(colors).toHaveLength(9);
  heatTicks.forEach((count, i) => {
    const density = count * heatIntensity / Math.sqrt(2 * Math.PI);
    expect(heatColors[5 + 4 * i]).toBeCloseTo(density);
    expect(heatColors[6 + 4 * i]).toBe(colors![2 * i]);
  });
});
