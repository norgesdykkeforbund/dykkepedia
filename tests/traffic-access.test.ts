// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import TrafficPage from "@/app/(dykkepedia)/moderering/trafikk/page";
import ModerationPage from "@/app/(dykkepedia)/moderering/page";
import { Traffic } from "@/components/community/traffic";

const mocks = vi.hoisted(() => ({ session: vi.fn(), read: vi.fn() }));
vi.mock("@/lib/content/live", () => ({
  getLiveEntries: () => [
    { slug: "Bjørn", title: "Bjørn", kind: "dive_site", region: { county: "Vestland" } },
    { slug: "Spring", title: "Spring", kind: "wreck", region: { county: "Vestland" } },
  ],
  getLiveArticles: () => [{ slug: "Nitrox", title: "Nitrox" }],
}));
vi.mock("next/headers", () => ({ cookies: () => new Map(), headers: () => new Headers() }));
vi.mock("@/lib/accounts/session", () => ({ sessionCookie: "session", session: mocks.session }));
vi.mock("@/lib/accounts/enabled", () => ({ accountsEnabled: true }));
vi.mock("@/components/community/moderation", () => ({ Moderation: () => null }));
vi.mock("node:fs/promises", () => ({ readFile: mocks.read, stat: () => ({ mtime: new Date(0) }) }));

it("requires a signed-in administrator", async () => {
  for (const user of [null, { admin: false }, { admin: true }]) {
    mocks.session.mockResolvedValue(user);
    if (user?.admin) expect((await ModerationPage()).props.children.props.children.props.href).toBe("/moderering/trafikk");
    else await expect(ModerationPage()).rejects.toThrow(user ? "404" : "NEXT_REDIRECT");
    if (!user) await expect(TrafficPage()).rejects.toThrow("NEXT_REDIRECT");
    else if (!user.admin) await expect(TrafficPage()).rejects.toThrow("404");
    else expect((await TrafficPage()).props.children.at(-1).type).toBe(Traffic);
  }
});

it("handles unavailable reports and renders only known labels and request counts", async () => {
  mocks.read.mockRejectedValueOnce(new Error("missing"));
  expect(renderToStaticMarkup(await Traffic())).toContain("ikke tilgjengelige");
  const row = (data: string) => ({ data, hits: { count: 42 }, visitors: { count: 999 } });
  mocks.read.mockResolvedValue(JSON.stringify({ visitors: { data: [row("20261225")] }, requests: { data: [row("/sok")] } }));
  const html = renderToStaticMarkup(await Traffic());
  expect(html).toContain("Forespørsler i alt");
  expect(html).toContain("Søk");
  expect(html).toContain("25.12.2026");
  expect(html).not.toContain("999");
});

it("joins public counts to current wiki pages, with locations grouped by county", async () => {
  const data = ["Bjørn", "Spring", "Nitrox", "Unknown"].map(slug => ({
    data: "/wiki/" + Buffer.from(slug).toString("hex"), hits: { count: 13 },
  }));
  mocks.read.mockResolvedValue(JSON.stringify({
    visitors: { data: [{ data: "20261225", hits: { count: 52 } }] }, requests: { data },
  }));
  const html = renderToStaticMarkup(await Traffic());
  expect(html).toContain("/wiki/Bj%C3%B8rn");
  expect(html).toContain("/wiki/Spring");
  expect(html).toContain("/wiki/Nitrox");
  expect(html).toContain("Vestland");
  expect(html).toContain(">26<");
  expect(html).not.toContain("Unknown");
});

it("preserves the server report during a GoatCounter outage", async () => {
  vi.stubEnv("GOATCOUNTER_TOKEN", "test-only");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  try {
    mocks.read.mockResolvedValue(JSON.stringify({
      visitors: { data: [{ data: "20261225", hits: { count: 22 } }] },
      requests: { data: [{ data: "/sok", hits: { count: 22 } }] },
    }));
    const html = renderToStaticMarkup(await Traffic());
    expect(html).toContain("midlertidig utilgjengelige");
    expect(html).toContain("Søk");
    expect(html).not.toContain("test-only");
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
});
