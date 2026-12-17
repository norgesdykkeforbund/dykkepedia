import { connection } from "next/server";
import { Suspense } from "react";
import { MapView } from "@/components/map/map-view";
import { getLiveEntries } from "@/lib/content/live";

export default async function MapPage() {
  if (process.env.DYKKEPEDIA_STANDALONE === "true") await connection();
  const entries = (await getLiveEntries()).filter((entry) => entry.lat !== null && entry.lon !== null);
  return (
    <main className="flex-1">
      <h1 className="sr-only">Kart over dykkesteder, vrak, klubber og butikker</h1>
      <Suspense fallback={<div className="h-[calc(100dvh-var(--header-h))]" />}>
        <MapView entries={entries} />
      </Suspense>
    </main>
  );
}
