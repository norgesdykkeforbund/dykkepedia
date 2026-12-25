import { accountsEnabled } from "@/lib/accounts/enabled";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { session, sessionCookie } from "@/lib/accounts/session";
import type { Metadata } from "next";
import { Moderation } from "@/components/community/moderation";

export const metadata: Metadata = { title: "Moderering", robots: { index: false, follow: false } };

export default async function ModerationPage() {
  const user = await session((await cookies()).get(sessionCookie)?.value);
  if (accountsEnabled && !user?.admin) {
    if (!user) redirect("/konto");
    notFound();
  }
  return (
    <main id="innhold" className="flex-1">
      <Moderation>{accountsEnabled && user?.admin ? <a className="mt-4 inline-block font-semibold text-link underline" href="/moderering/trafikk">Trafikk</a> : null}</Moderation>
    </main>
  );
}
