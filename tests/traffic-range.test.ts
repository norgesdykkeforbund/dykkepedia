import { expect, it } from "vitest";
import { trafficRange } from "@/lib/traffic-range";

const now = new Date("2026-01-03T00:01:00Z");

it("uses inclusive UTC days across the year boundary", () => {
  expect(trafficRange({}, now).range).toEqual({ from: "2025-12-28", to: "2026-01-03" });
  expect(trafficRange({ dager: "1" }, now).range).toEqual({ from: "2026-01-03", to: "2026-01-03" });
  expect(trafficRange({ dager: "90" }, now).range?.from).toBe("2025-10-06");
  expect(trafficRange({ fra: "2025-12-31", til: "2025-12-31" }, now).range?.to).toBe("2025-12-31");
});

it("rejects invalid, reversed, ambiguous and out-of-retention ranges", () => {
  for (const query of [{ dager: "91" }, { fra: "2026-01-01" }, { fra: "2025-11-31", til: "2026-01-02" },
    { fra: "2025-10-05", til: "2026-01-03" }, { fra: "2026-01-02", til: "2026-01-01" },
    { fra: "2026-01-03", til: "2026-01-04" }, { dager: ["1", "7"] }]) {
    expect(trafficRange(query, now).range).toBeNull();
  }
});
