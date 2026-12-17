"use client";

import { ChevronRight } from "lucide-react";
import { createContext, useContext, useEffect, useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

// The slug layout survives navigation between reading and editing a page.
// A different page starts with a fresh disclosure state.
const FactsContext = createContext<[boolean, (open: boolean) => void] | null>(null);

export function FactsProvider({ children }: { children: ReactNode }) {
  const state = useState(false);
  return <FactsContext.Provider value={state}>{children}</FactsContext.Provider>;
}

export function FactsPanel({ children }: { children: ReactNode }) {
  const shared = useContext(FactsContext);
  const local = useState(false);
  const [open, setOpen] = shared ?? local;
  const panelId = useId();

  useEffect(() => {
    const reveal = () => {
      if (location.hash === "#fakta") setOpen(true);
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [setOpen]);

  return (
    <section id="fakta" aria-label="Fakta" className="min-w-0 scroll-mt-[calc(var(--sticky-top)+1rem)] rounded-xl border border-border bg-card [overflow-wrap:anywhere]">
      <h2 className="hidden px-4 pt-4 font-display text-xl font-bold tracking-tight text-ink lg:block">Fakta</h2>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-1.5 rounded-xl px-4 py-3 text-sm font-semibold text-ink hover:bg-muted lg:hidden"
      >
        <ChevronRight aria-hidden className={cn("size-4 transition-transform", open && "rotate-90")} />
        Fakta
      </button>
      <div id={panelId} className={cn("px-4 pb-4 pt-3 lg:block lg:pt-4", !open && "hidden")}>{children}</div>
    </section>
  );
}
