import type { NextConfig } from "next";
import { OWN_SITE_ROUTE, clubSiteRewrites } from "./lib/club-sites";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
];

const nextConfig: NextConfig = {
  // A second build can go elsewhere (NEXT_DIST_DIR=.next-check) without disturbing a running `next start`.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  images: {
    // Archive images are originals (up to ~29 MB); let Next resize them.
    localPatterns: [{ pathname: "/media/**" }],
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  // Generated content is read with fs at runtime by API routes. The old wiki's
  // history (content/archive/) is read by the wiki pages and Siste endringer.
  outputFileTracingIncludes: {
    "/om": ["./content/archive/project.json"],
    "/api/**": ["./content/*.json", "./content/archive/*.json"],
    // archive/: page histories and old versions (lib/history.ts), and the old pictures' dates and places for the photo timeline (lib/content/archive-files.ts).
    "/wiki/**": ["./content/*.json", "./content/archive/*.json"],
    "/siste-endringer": ["./content/*.json", "./content/archive/history.json"],
    "/bilder": ["./content/*.json", "./content/archive/*.json"],
    // A club's tabs are its pages in Dykkepedia, and its dive sites the entries (lib/content/club-page.ts).
    "/klubb/**": ["./content/*.json"],
    "/klubbside/**": ["./content/*.json"],
  },
  // A club's own host is served the club's own site (lib/club-sites.ts). Before the files: its / is not Dykkepedia's.
  async rewrites() {
    return { beforeFiles: clubSiteRewrites(), afterFiles: [], fallback: [] };
  },
  // The club's own site is reached through its host; at Dykkepedia's address the same pages are at /klubb, with the header.
  async redirects() {
    return [{ source: `${OWN_SITE_ROUTE}/:path*`, destination: "/klubb/:path*", permanent: false }];
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      // The header's logo is a picture from public/logo/ (components/site-logo.tsx): let browsers keep it a day
      // without asking, then use it while they check. The names carry no hash, so a new drawing shows within a day.
      { source: "/logo/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      // The map's glyphs (public/glyphs/, for place names) never change; another font would get another folder.
      { source: "/glyphs/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=31536000" }] },
    ];
  },
};

export default nextConfig;
