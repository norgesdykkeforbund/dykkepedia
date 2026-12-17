// @vitest-environment node
import { expect, it, vi } from "vitest";
import { rateLimited, recentHits } from "@/lib/guards";

it("keeps a returning visitor's unexpired hits while retiring idle addresses", () => {
  const now = vi.spyOn(Date, "now");
  const record = (address: string) => rateLimited("test", address, 2, 100);
  try {
    now.mockReturnValue(0);
    expect(record("a")).toBe(false);
    expect(record("b")).toBe(false);
    now.mockReturnValue(80);
    expect(record("a")).toBe(false);
    expect(record("a")).toBe(true);
    now.mockReturnValue(100);
    expect(record("c")).toBe(false);
    expect(recentHits("test", "b", 100)).toBe(0);
    expect(recentHits("test", "a", 100)).toBe(1);
    expect(record("a")).toBe(false);
    expect(record("a")).toBe(true);
    now.mockReturnValue(200);
    expect(record("a")).toBe(false);
  } finally {
    now.mockRestore();
  }
});
