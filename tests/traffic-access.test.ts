// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import ModerationPage from "@/app/(dykkepedia)/moderering/page";
import { Traffic } from "@/components/community/traffic";

const mocks = vi.hoisted(() => ({ session: vi.fn(), read: vi.fn(), allowed: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: () => new Map(), headers: () => new Headers() }));
vi.mock("@/lib/accounts/session", () => ({ sessionCookie: "session", session: mocks.session }));
vi.mock("@/lib/accounts/enabled", () => ({ accountsEnabled: true }));
vi.mock("@/lib/moderation", () => ({ canModerate: mocks.allowed }));
vi.mock("@/components/community/moderation", () => ({ Moderation: () => null }));
vi.mock("node:fs/promises", () => ({ readFile: mocks.read, stat: () => ({ mtime: new Date(0) }) }));

it("requires a signed-in administrator even when local moderation is allowed", async () => {
  mocks.allowed.mockReturnValue(true);
  for (const user of [null, { admin: false }, { admin: true }]) {
    mocks.session.mockResolvedValue(user);
    const page = await ModerationPage();
    expect(page.props.children.props.children?.type).toBe(user?.admin ? Traffic : undefined);
  }
});

it("handles unavailable reports and renders only known labels and request counts", async () => {
  mocks.read.mockRejectedValueOnce(new Error("missing"));
  expect(renderToStaticMarkup(await Traffic())).toContain("ikke tilgjengelige");
  const row = (data: string) => ({ data, hits: { count: 42 }, visitors: { count: 999 } });
  mocks.read.mockResolvedValue(JSON.stringify({ visitors: { data: [row("20261225")] }, requests: { data: [row("/sok")] } }));
  const html = renderToStaticMarkup(await Traffic());
  expect(html).toContain("42 forespørsler");
  expect(html).toContain("Søk");
  expect(html).toContain("25.12.2026");
  expect(html).not.toContain("999");
});
