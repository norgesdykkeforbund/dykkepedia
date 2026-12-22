import { notFound } from "next/navigation";
import { PublicProfile } from "@/components/accounts/public-profile";
import { Footer } from "@/components/footer";
import { accountsEnabled } from "@/lib/accounts/enabled";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bidragsyter", robots: { index: false } };

export default async function ContributorPage({ params }: { params: Promise<{ name: string }> }) {
  if (!accountsEnabled) notFound();
  const { name } = await params;
  return (
    <>
      <PublicProfile name={name} />
      <Footer />
    </>
  );
}
