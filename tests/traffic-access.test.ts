// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import TrafficPage from "@/app/(dykkepedia)/moderering/trafikk/page";
import ModerationPage from "@/app/(dykkepedia)/moderering/page";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/moderering/trafikk/route";
import { Traffic } from "@/components/community/traffic";

const range = { from: "2026-12-24", to: "2026-12-25" };
const mocks = vi.hoisted(() => ({ session: vi.fn(), views: vi.fn(), history: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/content/live", () => ({
  getLiveEntries: () => [
    { slug: "Bjørn", title: "Bjørn", kind: "dive_site", lat: null, lon: null, region: { county: "Vestland" } },
    { slug: "Spring", title: "Spring", kind: "wreck", lat: 60, lon: 5, region: { county: "Vestland" } },
  ],
  getLiveArticles: () => [{ slug: "Nitrox", title: "Nitrox" }],
}));
vi.mock("next/headers", () => ({ cookies: () => new Map(), headers: () => new Headers() }));
vi.mock("@/lib/accounts/session", () => ({ sessionCookie: "session", currentAccount: mocks.session, session: mocks.session }));
vi.mock("@/lib/accounts/enabled", () => ({ accountsEnabled: true }));
vi.mock("@/components/community/moderation", () => ({ Moderation: () => null }));
vi.mock("@/lib/traffic-history", () => ({ trafficHistory: mocks.history }));
vi.mock("@/lib/goatcounter", () => ({ pageViews: mocks.views }));

it("requires a signed-in administrator", async () => {
  for (const user of [null, { admin: false }, { admin: true }]) {
    mocks.session.mockResolvedValue(user);
    if (user?.admin) expect((await ModerationPage()).props.children.props.children.props.href).toBe("/moderering/trafikk");
    else await expect(ModerationPage()).rejects.toThrow(user ? "404" : "NEXT_REDIRECT");
    if (!user) await expect(TrafficPage({ searchParams: Promise.resolve({}) })).rejects.toThrow("NEXT_REDIRECT");
    else if (!user.admin) await expect(TrafficPage({ searchParams: Promise.resolve({}) })).rejects.toThrow("404");
    else expect((await TrafficPage({ searchParams: Promise.resolve({}) })).props.children.at(-1).type).toBe(Traffic);
  }
});

it("shows an empty or unavailable report without falling back to server requests", async () => {
  mocks.views.mockRejectedValueOnce(new Error("offline"));
  const html = renderToStaticMarkup(await Traffic({ range }));
  expect(html).toContain("midlertidig utilgjengelige");
  expect(html).not.toContain("Forespørsler til serveren");
  mocks.views.mockResolvedValueOnce({ days: [], pages: new Map(), areas: new Map() });
  expect(renderToStaticMarkup(await Traffic({ range }))).toContain("Ingen sidevisninger");
});

it("charts browser views and links public pages with locations grouped by county", async () => {
  mocks.views.mockResolvedValueOnce({
    days: [{ day: "2026-12-24", count: 12 }, { day: "2026-12-25", count: 40 }],
    areas: new Map([["Wiki", 52]]), referrals: new Map([["Claude", 1]]), mtime: new Date(0),
    pages: new Map(["Bjørn", "Spring", "Nitrox", "Unknown"].map(slug => [slug, 13])),
  });
  const html = renderToStaticMarkup(await Traffic({ range }));
  expect(html.match(/<svg/g)).toHaveLength(1);
  expect(html).toContain("Sidevisninger per dag");
  expect(html).toContain("Claude");
  expect(html).toContain("/wiki/Bj%C3%B8rn");
  expect(html).toContain("/wiki/Spring");
  expect(html).toContain("/wiki/Nitrox");
  expect(html).toContain("Interesse etter fylke");
  expect(html).toContain("fylke=Vestland");
  expect(html).toContain("100");
  expect(html).toContain(">26<");
  expect(html).not.toContain("Unknown");
});

it("combines both sources on the transition day with one marker", async () => {
  const stats = (count: number) => ({
    days: [{ day: "2026-12-25", count }], areas: new Map([["Wiki", count]]), pages: new Map([["Spring", count]]),
  });
  mocks.history.mockResolvedValueOnce(stats(113));
  mocks.views.mockResolvedValueOnce({ ...stats(17), referrals: new Map(), mtime: new Date(0) });
  const html = renderToStaticMarkup(await Traffic({ range }));
  expect(mocks.views).toHaveBeenLastCalledWith({ from: "2026-12-25", to: "2026-12-25" });
  expect(html).toContain("GoatCounter tatt i bruk");
  expect(html.match(/<svg/g)).toHaveLength(1);
  expect(html).not.toContain(">113<");
  expect(html).not.toContain(">17<");
  expect(html).toContain(">130<");
});

it("restricts map counts to administrators and mapped public dive sites and wrecks", async () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date("2026-12-25T15:00:00Z"));
    const request = new NextRequest("https://dykkepedia.com/api/moderering/trafikk?fra=2026-12-24&til=2026-12-25");
    mocks.session.mockResolvedValueOnce(null).mockResolvedValueOnce({ admin: false }).mockResolvedValueOnce({ admin: true });
    expect((await GET(request)).status).toBe(401);
    expect((await GET(request)).status).toBe(403);
    const stats = (count: number) => ({
      days: [{ day: "2026-12-25", count }], areas: new Map(), pages: new Map([["Spring", count], ["Nitrox", 10], ["Bjørn", 3]]),
    });
    mocks.history.mockResolvedValueOnce(stats(11)).mockResolvedValueOnce(stats(5));
    mocks.views.mockResolvedValueOnce(stats(9));
    const response = await GET(request);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ range, views: [["Spring", 25]] });
  } finally {
    vi.useRealTimers();
  }
});
