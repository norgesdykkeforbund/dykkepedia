"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { publicPath, referral } from "@/lib/traffic";

export function PageView() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (navigator.doNotTrack === "1" || navigator.webdriver || last.current === pathname) return;
    const count = () => {
      if (document.visibilityState !== "visible" || last.current === pathname) return;
      const first = last.current === null;
      last.current = pathname;
      if (!publicPath(pathname)) return;
      void fetch("/api/trafikk", {
        method: "POST", credentials: "omit", referrerPolicy: "origin", keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: pathname, source: first ? referral(document.referrer) : undefined }),
      }).catch(() => {});
    };
    count();
    document.addEventListener("visibilitychange", count);
    return () => document.removeEventListener("visibilitychange", count);
  }, [pathname]);
  return null;
}
