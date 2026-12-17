"use client";

import { useEffect, useState } from "react";
import { wikiHref } from "@/lib/wiki-namespaces";
import Link from "@/components/hover-prefetch-link";

function useAccountStatus() {
  const [status, setStatus] = useState({ signedIn: false, admin: false });
  useEffect(() => {
    const refresh = () =>
      fetch("/api/konto?status", { cache: "no-store" })
        .then((response) => response.json())
        .then((data) => setStatus(data))
        .catch(() => setStatus({ signedIn: false, admin: false }));
    void refresh();
    window.addEventListener("pageshow", refresh);
    return () => window.removeEventListener("pageshow", refresh);
  }, []);
  return status;
}

export function ProjectActions({ slug }: { slug: string }) {
  const { admin } = useAccountStatus();
  if (!admin) return null;
  return (
    <nav className="mt-3 flex gap-4 text-sm font-semibold text-link underline">
      <Link href={wikiHref(slug) + "/rediger"}>Rediger</Link>
      <Link href={wikiHref(slug) + "/historikk"}>Historikk</Link>
    </nav>
  );
}

export function AccountLink() {
  const { signedIn } = useAccountStatus();
  return (
    <Link href="/konto" className="text-sm text-muted-foreground underline underline-offset-2">
      {signedIn ? "Min konto" : "Logg inn"}
    </Link>
  );
}
