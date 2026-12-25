// @vitest-environment node
import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";
import { historicalCounts } from "@/lib/traffic-history";

const range = { from: "2026-12-22", to: "2026-12-25" };

it("counts sanitized requests once before the exclusive UTC switch and filters by day", () => {
  const input = [
    "2026-12-22 15:13:01 /",
    "2026-12-22 15:13:02 /wiki/426ac3b8726e",
    "2026-12-24 00:00:00 /wiki",
    "2026-12-25 12:38:48 /wiki/426ac3b8726e",
    "2026-12-25 12:38:49 /",
  ].map(line => `127.0.0.1 ${line} 200 80\n`).join("");
  const raw = execFileSync("python3", ["scripts/ops/backfill-traffic.py"], { input, encoding: "utf8" });
  const data = historicalCounts(raw, range)!;
  expect(data.areas.get("Wiki")).toBe(3);
  expect(data.pages.get("Bjørn")).toBe(2);
  expect(data.days).toHaveLength(3);
  expect(historicalCounts(raw, { ...range, from: range.to })?.pages.get("Bjørn")).toBe(1);
  expect(historicalCounts(raw, { from: "2026-12-23", to: "2026-12-23" })).toBeNull();
});

it("rejects raw paths, unknown sections and invalid counts", () => {
  for (const item of [{ "/wiki/Private": 1 }, { "/konto": 1 }, { "/": -2 }]) {
    expect(() => historicalCounts(JSON.stringify({ "2026-12-22": item }), range)).toThrow();
  }
});
