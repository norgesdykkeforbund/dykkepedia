import { accountsEnabled } from "@/lib/accounts/enabled";
import { canModerate } from "@/lib/moderation";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { session, sessionCookie } from "@/lib/accounts/session";
import type { Metadata } from "next";
import { latestRevision } from "@/lib/revisions";
import { ABOUT_SLUG } from "@/lib/wiki-namespaces";
import { defaultLogoPosition } from "@/lib/ndf-logo";
import { Moderation } from "@/components/community/moderation";

export const metadata: Metadata = { title: "Moderering", robots: { index: false, follow: false } };

export default async function ModerationPage() {
  const user = await session((await cookies()).get(sessionCookie)?.value);
  if (accountsEnabled && !canModerate(user, await headers())) {
    if (!user) redirect("/konto");
    notFound();
  }
  const about = accountsEnabled ? null : await latestRevision(ABOUT_SLUG);
  return (
    <main id="innhold" className="flex-1">
      <Moderation logo={accountsEnabled ? undefined : { position: about?.doc.fields.ndfLogo ?? defaultLogoPosition, parent: about?.id ?? null }} />
    </main>
  );
}
