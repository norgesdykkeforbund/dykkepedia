"use client";

import { UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { readingHref, wikiHref } from "@/lib/wiki-namespaces";
import Link from "@/components/hover-prefetch-link";

export function useAccountStatus() {
  const [status, setStatus] = useState({ signedIn: false, admin: false });
  useEffect(() => {
    let current: AbortController | undefined;
    const refresh = () => {
      current?.abort();
      current = new AbortController();
      const { signal } = current;
      void fetch("/api/konto?status", { signal, cache: "no-store" })
        .then((response) => response.json())
        .then((data) => { if (!signal.aborted) setStatus(data); })
        .catch(() => { if (!signal.aborted) setStatus({ signedIn: false, admin: false }); });
    };
    void refresh();
    window.addEventListener("pageshow", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("account-change", refresh);
    return () => {
      current?.abort();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("account-change", refresh);
    };
  }, []);
  return status;
}

export function ProjectActions({ slug, editing = false }: { slug: string; editing?: boolean }) {
  const { admin } = useAccountStatus();
  if (!admin && !editing) return null;
  return (
    <nav className="mt-3 flex gap-4 text-sm font-semibold text-link underline">
      <Link scroll={false} href={editing ? readingHref(slug) : wikiHref(slug) + "/rediger"}>{editing ? "Avbryt" : "Rediger"}</Link>
      <Link href={wikiHref(slug) + "/historikk"}>Historikk</Link>
    </nav>
  );
}

export function AccountLink({ header = false, onClick }: { header?: boolean; onClick?: () => void }) {
  const { signedIn } = useAccountStatus();
  return (
    <Link href="/konto" onClick={onClick} className={header
      ? "flex h-11 items-center gap-2 whitespace-nowrap rounded-lg px-3 lg:h-10 lg:border lg:border-white/40 text-sm font-semibold text-primary-foreground hover:bg-white/10"
      : "text-sm text-muted-foreground underline underline-offset-2"}>
      {header && <UserRound aria-hidden size={18} className="lg:hidden" />}
      {signedIn ? "Min konto" : "Logg inn"}
    </Link>
  );
}
