import type { Metadata } from "next";
import { connection } from "next/server";
import { AboutView } from "@/components/detail/about-view";
import { Footer } from "@/components/footer";
import { getLivePage } from "@/lib/content/live";
import { ABOUT_SLUG } from "@/lib/wiki-namespaces";

export const metadata: Metadata = {
  title: "Om",
  description: "Om Dykkepedia: historien, nivåene, datakildene, kildekoden og kontakt.",
};

export default async function AboutPage() {
  if (process.env.DYKKEPEDIA_STANDALONE === "true") await connection();
  const live = await getLivePage(ABOUT_SLUG);
  if (!live || !("page" in live)) throw new Error("Missing about page");
  const { page } = live;
  return (
    <>
      <main id="innhold" className="flex-1">
        <AboutView page={page} position={live.doc.fields.ndfLogo} />
      </main>
      <Footer />
    </>
  );
}
