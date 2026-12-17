import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { canIndex, canonicalOrigin } from "@/lib/publication";

export default async function robots(): Promise<MetadataRoute.Robots> {
  if (!canIndex((await headers()).get("host"))) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/konto", "/moderering", "/ny", "/tilbakemelding"] },
    sitemap: canonicalOrigin + "/sitemap.xml",
  };
}
