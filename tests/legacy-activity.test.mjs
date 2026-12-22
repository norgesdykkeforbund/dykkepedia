import { expect, it } from "vitest";
import { activeIds } from "../scripts/accounts/legacy-activity.mjs";

it("requires five distinct article or file revisions across two UTC days after the migration", () => {
  const row = (revid, day = "2024-01-01", ns = 0) => ({ userid: 7, timestamp: day + "T00:00:00Z", ns, revid });
  const four = [row(1), row(2), row(3), row(4)];
  expect(activeIds([...four, row(5), row(6, "2023-12-31"), row(7, "2024-02-01", 2)])).toEqual([]);
  expect(activeIds([...four.slice(1), row(4), row(5, "2024-02-01")])).toEqual([]);
  expect(activeIds([...four, row(5, "2024-02-01", 6)])).toEqual([7]);
});
