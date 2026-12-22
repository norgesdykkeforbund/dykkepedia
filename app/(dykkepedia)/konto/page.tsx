import { accountsEnabled } from "@/lib/accounts/enabled";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { AccountPanel } from "@/components/accounts/account-panel";

export const metadata: Metadata = { title: "Min konto", robots: { index: false, follow: false } };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ bruker?: string; profil?: string; admin?: string }> }) {
  if (!accountsEnabled) notFound();
  const { bruker, profil, admin } = await searchParams;
  if (process.env.NODE_ENV === "development") {
    const host = (await headers()).get("host") ?? "";
    if (/^127\.0\.0\.1(:\d+)?$/.test(host)) {
      const query = typeof bruker === "string" ? "?bruker=" + encodeURIComponent(bruker) : profil === "1" ? "?profil=1" : "";
      redirect(`http://${host.replace("127.0.0.1", "localhost")}/konto${query}`);
    }
  }
  return (
    <main id="innhold" className="mx-auto w-full max-w-lg flex-1 px-4 pb-24 pt-10 sm:pt-16">
      <AccountPanel newAdmin={admin === "1"} claiming={profil === "1" || Boolean(bruker)} requested={typeof bruker === "string" ? bruker.slice(0, 100) : ""} />
    </main>
  );
}
