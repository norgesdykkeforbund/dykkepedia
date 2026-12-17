"use client";

import { useEffect, useState } from "react";
import Link from "@/components/hover-prefetch-link";

export function AccountLink() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    const refresh = () =>
      fetch("/api/konto?status", { cache: "no-store" })
        .then((response) => response.json())
        .then((data) => setSignedIn(Boolean(data.signedIn)))
        .catch(() => {});
    void refresh();
    window.addEventListener("pageshow", refresh);
    return () => window.removeEventListener("pageshow", refresh);
  }, []);
  return (
    <Link href="/konto" className="text-sm text-muted-foreground underline underline-offset-2">
      {signedIn ? "Min konto" : "Logg inn"}
    </Link>
  );
}
