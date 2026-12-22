// Profile claims and signed edits change independently of article revisions.
// Serve them dynamically while keeping the normal /wiki article cache.
import { notFound } from "next/navigation";
import { accountsEnabled } from "@/lib/accounts/enabled";
import { splitNamespace } from "@/lib/wiki-namespaces";
import WikiPage from "../../wiki/[slug]/page";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } };

export default async function ProfilePage(props: { params: Promise<{ slug: string }> }) {
  if (!accountsEnabled || splitNamespace((await props.params).slug)?.ns !== "profile") notFound();
  return WikiPage(props);
}
