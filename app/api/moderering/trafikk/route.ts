import { NextResponse, type NextRequest } from "next/server";
import { accountsEnabled } from "@/lib/accounts/enabled";
import { moderatorRefusal } from "@/lib/moderation";
import { getLiveEntries } from "@/lib/content/live";
import { trafficReport } from "@/lib/traffic-report";
import { trafficRange } from "@/lib/traffic-range";

export async function GET(request: NextRequest) {
  if (!accountsEnabled) return new NextResponse(null, { status: 404 });
  const refused = await moderatorRefusal(request);
  if (refused) return refused;
  const { range } = trafficRange(Object.fromEntries(request.nextUrl.searchParams));
  if (!range) return new NextResponse(null, { status: 400 });
  const report = await trafficReport(range);
  if (report.offline) return new NextResponse(null, { status: 503 });
  const views = (await getLiveEntries())
    .filter(entry => (entry.kind === "dive_site" || entry.kind === "wreck") && entry.lat !== null && entry.lon !== null)
    .map(({ slug }) => [slug, report.pages.get(slug) ?? 0]);
  return NextResponse.json({ range, views }, { headers: { "Cache-Control": "private, no-store" } });
}
