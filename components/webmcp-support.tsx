"use client";

import { useEffect, useState } from "react";

type WithModelContext = {
  modelContext?: { registerTool?: unknown };
};

/**
 * Notices on /developers whether this browser can register WebMCP tools.
 * Reads document.modelContext (with the earlier navigator.modelContext
 * fallback, as components/webmcp.tsx); renders nothing until checked, so the
 * page does not shift. Unsupported browsers get a pointer to the HTTP API
 * and the MCP server instead; no errors are raised either way.
 */
export function WebMcpSupport() {
  const [support, setSupport] = useState<"unknown" | "supported" | "unsupported">("unknown");
  useEffect(() => {
    try {
      const context = (document as WithModelContext).modelContext ?? (navigator as WithModelContext).modelContext;
      setSupport(typeof context?.registerTool === "function" ? "supported" : "unsupported");
    } catch {
      setSupport("unsupported");
    }
  }, []);
  if (support === "unknown") return null;
  return support === "supported" ? (
    <p className="rounded-lg border border-border bg-card p-4 text-sm leading-6">
      Nettleseren din støtter WebMCP. Åpne en side på Dykkepedia, så kan kompatible agenter
      oppdage verktøyet <code>search_dykkepedia</code>.
    </p>
  ) : (
    <p className="rounded-lg border border-border bg-card p-4 text-sm leading-6">
      Nettleseren din støtter ikke WebMCP ennå. Bruk HTTP API-et eller MCP-tjeneren i stedet;
      de virker i alle verktøy.
    </p>
  );
}
