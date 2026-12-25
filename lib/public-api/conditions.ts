/**
 * Public conditions for a place page, shared by the versioned HTTP API
 * (app/api/v1/conditions/[slug]) and the MCP get_conditions tool. The data
 * comes from MET Norway, Kartverket and Open-Meteo (CC BY 4.0); see
 * lib/conditions.ts. Null when the page is missing or has no position.
 */
import { getConditions, type Conditions } from "@/lib/conditions";
import { getLivePage } from "@/lib/content/live";

export async function conditionsForSlug(slug: string): Promise<Conditions | null> {
  const live = await getLivePage(slug);
  const entry = live && "page" in live ? live.entry : null;
  if (!entry || entry.lat === null || entry.lon === null) return null;
  return getConditions(entry.lat, entry.lon, {
    freshwater: entry.tags.includes("freshwater") || entry.tags.includes("altitude"),
    abroad: entry.tags.includes("abroad"),
  });
}
