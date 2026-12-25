import type { NextConfig } from "next";
import { canonicalOrigin, OWN_SITE_ROUTE, clubSiteRewrites } from "./lib/club-sites";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
];

const nextConfig: NextConfig = {
  // Keep the maintainer guide hand-written. CI checks package advisories.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The portable CI build has no access to production data. Carry the
  // country policy with the build even when the runtime has a new environment.
  ...(process.env.DYKKEPEDIA_STANDALONE === "true" && {
    output: "standalone",
    env: { DYKKEPEDIA_STANDALONE: "true" },
  }),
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
    "/lenke": ["./content/*.json", "./content/archive/*.json"],
    "/lenke/**": ["./content/*.json", "./content/archive/*.json"],
    "/bilder/fil/**": ["./content/*.json", "./content/archive/*.json"],
    "/images/**": ["./content/archive/files.json", "./content/archive/links.json"],
    "/media/**": ["./content/archive/files.json"],
    "/om": ["./content/archive/project.json"],
    "/mcp": [
      "./content/*.json", "./content/archive/*.json", "./lib/mcp/guest.mjs",
      "./node_modules/quickjs-emscripten*/**/*", "./node_modules/@jitl/quickjs-*/**/*",
    ],
    "/api/**": ["./content/*.json", "./content/archive/*.json"],
    // The bulk export and the data dictionary read the same public catalog as the API.
    "/data/**": ["./content/*.json", "./content/archive/*.json"],
    // archive/: page histories and old versions (lib/history.ts), and the old pictures' dates and places for the photo timeline (lib/content/archive-files.ts).
    "/profil/**": ["./content/*.json", "./content/archive/*.json"],
    "/wiki/**": ["./content/*.json", "./content/archive/*.json"],
    "/sitemap.xml": ["./content/*.json", "./content/archive/project.json"],
    "/siste-endringer": ["./content/*.json", "./content/archive/history.json"],
    "/bilder": ["./content/*.json", "./content/archive/*.json"],
    // A club's tabs are its pages in Dykkepedia, and its dive sites the entries (lib/content/club-page.ts).
    "/klubb/**": ["./content/*.json"],
    "/klubbside/**": ["./content/*.json"],
  },
  // A club's own host is served the club's own site (lib/club-sites.ts). Before the files: its / is not Dykkepedia's.
  async rewrites() {
    // Keep ordinary wiki pages static. Only legacy query links need a lookup.
    // A page's Markdown address (/wiki/<slug>.md, advertised as rel="alternate"
    // type="text/markdown") is mapped here, in the router, rather than in
    // proxy.ts: a middleware rewrite builds its target from request.url, which
    // behind the droplet's nginx is the internal bind address (localhost:3100),
    // not the public origin.
    const markdownPage = { source: "/wiki/:slug.md", destination: "/api/v1/pages/:slug/markdown" };
    const queryLinks = ["oldid", "diff", "curid", "action", "search"].map(key => ({
      source: "/wiki/:slug",
      has: [{ type: "query" as const, key }],
      destination: "/lenke/:slug",
    }));
    return {
      beforeFiles: [
        ...clubSiteRewrites(),
        markdownPage,
        ...queryLinks,
        // Profile ownership and signed edits must bypass the article cache.
        ...(process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED === "true"
          ? [{ source: "/wiki/:slug((?:%3A|:)?(?:bruker|user)(?:%20)*(?:%3A|:).+)", destination: "/profil/:slug" }]
          : []),
        { source: "/wiki/:slug((?:fil|bilde|image|file)(?:%3A|:).+)", destination: "/bilder/fil/:slug" },
        { source: "/wiki/:slug((?:spesial|special)(?:%3A|:).+)", destination: "/lenke/:slug" },
        { source: "/wiki", destination: "/lenke" },
        { source: "/mediawiki/images/:path+", destination: "/images/:path+" },
        { source: "/w/images/:path+", destination: "/images/:path+" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  // The club's own site is reached through its host; at Dykkepedia's address the same pages are at /klubb, with the header.
  async redirects() {
    // Explicit edge redirects preserve the query, including title and oldid.
    // Both script-style and PATH_INFO links occur in the archive.
    const scripts = ["/mediawiki/index.php", "/w/index.php", "/index.php", "/index.php5", "/wiki/index.php"];
    return [
      { source: "/:path*", has: [{ type: "host", value: "www\\.dykkepedia\\.com" }], destination: "https://dykkepedia.com/:path*", permanent: true },
      { source: `${OWN_SITE_ROUTE}/:path*`, destination: "/klubb/:path*", permanent: false },
      ...scripts.map(script => ({ source: script + "/:title*", destination: "/lenke/:title*", permanent: true })),
    ];
  },
  async headers() {
    return [
      // The Link header advertises /llms.txt on every response, including the
      // API and other non-HTML answers; HTML pages also carry the same
      // relation as <link rel="describedby"> (app/(dykkepedia)/layout.tsx).
      // The value uses canonicalOrigin, not DYKKEPEDIA_ORIGIN: headers() is
      // evaluated when the package is built (CI), where the runtime origin
      // env is not set, while route handlers read it on the server.
      {
        source: "/(.*)",
        headers: [...securityHeaders, { key: "Link", value: `<${canonicalOrigin}/llms.txt>; rel="describedby"` }],
      },
      // The header's logo is a picture from public/logo/ (components/site-logo.tsx): let browsers keep it a day
      // without asking, then use it while they check. The names carry no hash, so a new drawing shows within a day.
      { source: "/logo/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      // The map's glyphs (public/glyphs/, for place names) never change; another font would get another folder.
      { source: "/glyphs/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=31536000" }] },
    ];
  },
};

export default nextConfig;
