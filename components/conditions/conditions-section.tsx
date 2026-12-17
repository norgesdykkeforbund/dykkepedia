"use client";

import { escapedAnchor } from "@/lib/wiki-namespaces";
import { ChevronDown, Waves } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "@/lib/utils";
import { ConditionsPanel } from "@/components/conditions/conditions-panel";

/**
 * "Forhold nå" in the place page's sidebar. On a wide screen it is always
 * open; on a phone it is one row that opens in place, so the text comes
 * early. The data is fetched either way, so opening it is instant.
 */
export function ConditionsSection({ slug, coastal, id }: { slug: string; coastal: boolean; id?: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <section id={id} aria-labelledby="forhold" className="scroll-mt-[calc(var(--sticky-top)+1rem)]">
      {id && escapedAnchor(id) !== id && <span id={escapedAnchor(id)} className="block scroll-mt-[calc(var(--sticky-top)+1rem)]" />}
      <h2 id="forhold" className="hidden font-display text-xl font-bold tracking-tight text-ink lg:block">
        Forhold nå
      </h2>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left transition-colors hover:bg-muted lg:hidden"
      >
        <Waves className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-ink">Forhold nå</span>
          <span className="block text-xs text-muted-foreground">{coastal ? "Vær, vind, bølger og tidevann" : "Vær og vind"}</span>
        </span>
        <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition-transform duration-200", open && "rotate-180")} aria-hidden />
      </button>
      <div id={panelId} className={cn("mt-4", open ? "block" : "hidden", "lg:block")}>
        <ConditionsPanel slug={slug} coastal={coastal} />
      </div>
    </section>
  );
}
