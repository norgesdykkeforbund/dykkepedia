"use client";

import { useEffect } from "react";
import type { PageHit } from "@/app/api/sok/route";
import { readingHref } from "@/lib/wiki-namespaces";

const search = {
  name: "search_dykkepedia",
  description: "Finn offentlige sider etter navn på dykkesteder, vrak, klubber, butikker og artikler. Gir opptil åtte treff med lenker. Søker bare i titler.",
  annotations: { readOnlyHint: true, untrustedContentHint: true },
  inputSchema: {
    type: "object",
    properties: { query: { type: "string", minLength: 2, maxLength: 60 } },
    required: ["query"],
    additionalProperties: false,
  },
  async execute(input: { query: string }, { signal }: { signal?: AbortSignal } = {}) {
    const query = typeof input?.query === "string" ? input.query.trim() : "";
    if (query.length < 2 || query.length > 60) return { error: "Søk med 2–60 tegn." };
    try {
      const response = await fetch("/api/sok?" + new URLSearchParams({ q: query }), {
        credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal,
      });
      if (response.ok) {
        const hits: PageHit[] = await response.json();
        return {
          results: hits.map(({ slug, title, kind, place }) => ({
            title, kind, place, url: new URL(readingHref(slug), window.location.origin).href,
          })),
        };
      }
    } catch (error) {
      signal?.throwIfAborted();
      if (error instanceof DOMException && error.name === "AbortError") throw error;
    }
    return { error: "Søket mislyktes. Prøv igjen senere." };
  },
};

type WithModelContext = {
  modelContext?: {
    registerTool(tool: typeof search, options: { signal: AbortSignal }): void | Promise<void>;
    unregisterTool?(name: string): void;
  };
};

export function WebMcp() {
  useEffect(() => {
    const controller = new AbortController();
    try {
      // Earlier Chrome builds put the API on navigator instead of document.
      const context = (document as WithModelContext).modelContext ?? (navigator as WithModelContext).modelContext;
      if (typeof context?.registerTool !== "function") return;
      const registered = context.registerTool(search, { signal: controller.signal });
      // Registration can be denied by browser policy. Keep ordinary search available.
      registered?.catch(() => {});
      return () => {
        controller.abort();
        context.unregisterTool?.(search.name);
      };
    } catch {
      controller.abort();
    }
  }, []);
  return null;
}
