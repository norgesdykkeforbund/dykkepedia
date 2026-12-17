// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("only opens indexing on the explicitly enabled canonical production host", async () => {
  vi.stubEnv("DYKKEPEDIA_ORIGIN", "https://dykkepedia.com");
  vi.stubEnv("DYKKEPEDIA_INDEXING", undefined);
  vi.stubEnv("VERCEL_ENV", "production");
  const { canIndex } = await import("@/lib/publication");
  expect(canIndex("dykkepedia.com")).toBe(false);
  vi.stubEnv("DYKKEPEDIA_INDEXING", "true");
  expect(canIndex("dykkepedia.com")).toBe(true);
  for (const host of ["scuba-smoky.vercel.app", "www.dykkepedia.com", "sub-bsi.no", "dykkepedia.no", null]) {
    expect(canIndex(host)).toBe(false);
  }
  vi.stubEnv("VERCEL_ENV", "preview");
  expect(canIndex("dykkepedia.com")).toBe(false);
});

it("keeps the staging build closed even with a canonical host header", async () => {
  vi.stubEnv("DYKKEPEDIA_ORIGIN", "https://scuba-smoky.vercel.app");
  vi.stubEnv("DYKKEPEDIA_INDEXING", "true");
  vi.stubEnv("VERCEL_ENV", "production");
  const { canIndex } = await import("@/lib/publication");
  expect(canIndex("dykkepedia.com")).toBe(false);
});
