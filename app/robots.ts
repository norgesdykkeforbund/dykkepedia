import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { canIndex, canonicalOrigin } from "@/lib/publication";

export default async function robots(): Promise<MetadataRoute.Robots> {
  if (!canIndex((await headers()).get("host"))) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    // The versioned public read API is meant to be discovered; the rest of
    // /api/ stays disallowed. Robots use the longest match, so /api/v1/ wins.
    rules: { userAgent: "*", allow: ["/", "/api/v1/"], disallow: ["/api/", "/konto", "/moderering", "/ny", "/tilbakemelding"] },
    sitemap: canonicalOrigin + "/sitemap.xml",
  };
}
