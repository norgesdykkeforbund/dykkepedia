import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, IBM_Plex_Sans } from "next/font/google";
import { DYKKEPEDIA_ORIGIN } from "@/lib/club-sites";
import "./globals.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display", display: "swap" });
const body = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(DYKKEPEDIA_ORIGIN),
  title: { default: "Dykkepedia – dykkesteder, vrak og forhold i Norge", template: "%s · Dykkepedia" },
  description: "Kart og oversikt over dykkesteder, vrak, klubber og gassfylling i Norge, med vær, tidevann, sjøtemperatur og kjøretid.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#001947",
};

/**
 * Marks the page when the browser's scrollbars take a strip of their own rather than float over it: there the page
 * below the header scrolls by itself (`[data-page]`, app/globals.css), so the scrollbar starts under the header, and
 * `--scrollbar-w` is the strip's width, for what floats at the right edge (components/feedback-link.tsx). Runs before
 * the page is drawn, so the layout doesn't change under the reader.
 */
const SCROLLBAR_PROBE = `(()=>{const h=document.documentElement,d=document.createElement("div");d.style.cssText="position:absolute;top:-200px;width:100px;height:100px;overflow:scroll";h.appendChild(d);const w=d.offsetWidth-d.clientWidth;if(w>0){h.dataset.scrollbars="classic";h.style.setProperty("--scrollbar-w",w+"px")}d.remove()})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nb" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCROLLBAR_PROBE }} />
      </head>
      {/* Dykkepedia's header and helpers are in app/(dykkepedia)/layout.tsx; a club's own site (app/(klubbside)) has none of them. */}
      <body className="flex min-h-dvh flex-col font-sans antialiased">{children}</body>
    </html>
  );
}
