// @vitest-environment node
import { expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/sok/route";
import { searchPages } from "@/lib/content/search-index";
import { projectArticles } from "@/lib/content/archive";

vi.mock("@/lib/content/live", () => ({ getLiveEntries: async () => [], getLiveArticles: async () => [] }));
vi.mock("@/lib/content/load", () => ({ getArticles: () => [], getPageSlugs: () => [] }));
vi.mock("@/lib/revisions", () => ({ latestRevisionId: async () => 0 }));

it("finds the team in both searches and limits archived results to public project pages", async () => {
  const team = { slug: "Dykkepedia:Dykkepedia_Team", title: "Dykkepedia Team" };
  const response = await GET(new NextRequest("https://example.org/api/sok?q=team"));
  expect(await response.json()).toEqual([expect.objectContaining(team)]);
  expect((await searchPages("Dykkepedia Team")).hits[0]).toMatchObject(team);
  expect(projectArticles().map(({ slug }) => slug).sort()).toEqual([
    team.slug, "Dykkepedia:Nyhetsbrev_1", "Dykkepedia:Om", "Dykkepedia:Om_nettstedet", "Dykkepedia:Tillatelser",
  ]);
});
