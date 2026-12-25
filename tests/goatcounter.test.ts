// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/trafikk/route";
import { pageViews } from "@/lib/goatcounter";
import { referral } from "@/lib/traffic";
vi.mock("@/lib/revisions", () => ({ createdSlug: async () => null }));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

function post(path: string, headers = {}, source = "https://secret.example") {
  return POST(new NextRequest("https://dykkepedia.com/api/trafikk", {
    method: "POST", headers: { host: "dykkepedia.com", origin: "https://dykkepedia.com", ...headers },
    body: JSON.stringify({ path, source }),
  }));
}

it("forwards public pageviews without cookies, identifiers, full URLs or raw headers", async () => {
  vi.stubEnv("GOATCOUNTER_TOKEN", "test");
  const send = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", send);
  for (const path of ["/konto", "/wiki/Bruker%3ATest", "/wiki/Spring/rediger", "/sok?q=test", "/wiki/Missing-123456"]) await post(path);
  for (const headers of [{ purpose: "prefetch" }, { "sec-purpose": "prefetch" }, { "next-router-prefetch": "1" },
    { dnt: "1" }, { "user-agent": "GPTBot" }, { origin: "https://other.example" }]) await post("/", headers);
  expect(send).not.toHaveBeenCalled();
  await post("/wiki/Spring", { cookie: "example=secret", "x-forwarded-for": "192.0.2.2" });
  expect(send).toHaveBeenCalledTimes(1);
  expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({ no_sessions: true, hits: [{ path: "/wiki/Spring" }] });
  expect(send.mock.calls[0][1].headers).toEqual({ Authorization: "Bearer test", "Content-Type": "application/json" });
  expect(referral("https://notchatgpt.com")).toBeUndefined();
});

it("keeps browser views separate from log totals and groups known referrers", async () => {
  vi.stubEnv("GOATCOUNTER_TOKEN", "test");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ hits: [
    { path: "/wiki/Bjørn", count: 2, stats: [{ day: "2026-12-25", daily: 2 }] },
  ] })).mockResolvedValueOnce(Response.json({ stats: [{ name: "https://chatgpt.com", count: 1 }] })));
  const report = await pageViews({ from: "2026-12-23", to: "2026-12-25" });
  for (const [url] of vi.mocked(fetch).mock.calls) {
    const query = new URL(String(url)).searchParams;
    expect(query.get("start")).toBe("2026-12-23T00:00:00Z");
    expect(query.get("end")).toBe("2026-12-25T23:59:59Z");
  }
  expect(report.areas.get("Wiki")).toBe(2);
  expect(report.referrals.get("ChatGPT")).toBe(1);
  expect(report.days[0]).toEqual({ day: "2026-12-25", count: 2 });
  expect(report.pages.get("Bjørn")).toBe(2);
});
