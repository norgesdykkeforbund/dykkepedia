import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Footer } from "@/components/footer";
import { OverviewDefault, OverviewView } from "@/components/overview/overview-view";
import { clubSiteOfPage } from "@/lib/club-sites";
import { getLiveArticles, getLiveDiscussions, getLiveEntries } from "@/lib/content/live";

export const metadata: Metadata = {
  title: "Oversikt",
  description: "Dykkesteder, vrak, dykkeklubber, dykkebutikker, artikler og diskusjoner om dykking i Norge, sortert etter fylke.",
};

export default async function OverviewPage() {
  if (process.env.DYKKEPEDIA_STANDALONE === "true") await connection();
  // Each row shows its excerpt; together they add about 160 kB before compression.
  const entries = await getLiveEntries();
  // A club's own pages are read in tabs at /klubb/… (lib/club-sites.ts).
  const articles = (await getLiveArticles()).filter((article) => !clubSiteOfPage(article.slug));
  const discussions = await getLiveDiscussions();
  return (
    <>
      <main id="innhold" className="flex-1">
        {/* The fallback is the unfiltered list, so it is in the HTML; both get the same arrays, which the payload carries once. */}
        <Suspense fallback={<OverviewDefault entries={entries} articles={articles} discussions={discussions} />}>
          <OverviewView entries={entries} articles={articles} discussions={discussions} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
