import type { Metadata } from "next";
import Link from "@/components/hover-prefetch-link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Traffic } from "@/components/community/traffic";
import { accountsEnabled } from "@/lib/accounts/enabled";
import { session, sessionCookie } from "@/lib/accounts/session";

export const metadata: Metadata = { title: "Trafikk", robots: { index: false, follow: false } };

export default async function TrafficPage() {
  if (!accountsEnabled) notFound();
  const user = await session((await cookies()).get(sessionCookie)?.value);
  if (!user) redirect("/konto");
  if (!user.admin) notFound();
  return <main id="innhold" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
    <Link className="text-sm text-link underline" href="/moderering">Tilbake til moderering</Link>
    <h1 className="mt-4 font-display text-4xl font-bold text-ink">Trafikk</h1>
    <Traffic />
  </main>;
}
