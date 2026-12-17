"use client";

import { MapPin, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { type AddressHit, addressLabel, addressQuery } from "@/lib/address";
import { cn } from "@/lib/utils";

/**
 * A search for a Norwegian address that sets the position (lib/address.ts, /api/adresser). Choosing a suggestion
 * reports its point. A paste keeps its line breaks here, so a whole letterhead can be pasted: name, street, postcode,
 * country and organisation number. When a paste finds exactly one address, it is chosen at once.
 */
export function AddressSearch({ onPick, className }: { onPick: (lat: number, lon: number) => void; className?: string }) {
  const listId = useId();
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [answer, setAnswer] = useState<{ query: string; hits: AddressHit[]; failed: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  /** The query of a paste, to be chosen at once if it finds one address. */
  const pasted = useRef<string | null>(null);
  const query = addressQuery(value);
  const long = query.replace(/[\s,]/g, "").length >= 3;

  const choose = (hit: AddressHit) => {
    onPick(hit.lat, hit.lon);
    setValue(addressLabel(hit));
    setOpen(false);
    setActive(-1);
  };
  const chooseLater = useRef(choose);
  useEffect(() => {
    chooseLater.current = choose;
  });

  useEffect(() => {
    if (!long) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/api/adresser?q=${encodeURIComponent(query)}`, { signal: controller.signal })
        .then(async (response) => ({ failed: !response.ok, hits: response.ok ? ((await response.json()) as AddressHit[]) : [] }))
        .then(({ failed, hits }) => {
          setAnswer({ query, hits, failed });
          if (pasted.current !== query) return;
          pasted.current = null;
          if (hits.length === 1) chooseLater.current(hits[0]);
        })
        .catch(() => undefined);
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [long, query]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const answered = long && answer?.query === query;
  const hits = answered ? answer.hits : [];
  const showList = open && answered;

  return (
    <div ref={box} className={cn("relative", className)}>
      <label className="flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-3 text-foreground focus-within:border-ring">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          type="search"
          role="combobox"
          aria-label="Søk etter adresse"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          value={value}
          placeholder="Søk etter adresse, eller lim den inn"
          onChange={(event) => {
            setValue(event.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onPaste={(event) => {
            const text = event.clipboardData.getData("text");
            // A pasted block keeps its lines here; the field itself would join them and lose where they part.
            if (/[\r\n]/.test(text)) {
              event.preventDefault();
              setValue(addressQuery(text));
              setOpen(true);
              setActive(-1);
              pasted.current = addressQuery(text);
            } else if (!value) pasted.current = addressQuery(text);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setOpen(true);
              setActive(Math.min(hits.length - 1, active + 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive(Math.max(-1, active - 1));
            } else if (event.key === "Enter") {
              // Never submits the form: the first suggestion, or the highlighted one.
              event.preventDefault();
              const hit = hits[Math.max(0, active)];
              if (showList && hit) choose(hit);
            } else if (event.key === "Escape") {
              setOpen(false);
            }
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none focus-visible:outline-none placeholder:text-muted-foreground/80 [&::-webkit-search-cancel-button]:hidden"
        />
        {value ? (
          <button type="button" onClick={() => setValue("")} className="grid size-7 place-items-center rounded-full text-muted-foreground hover:bg-muted" aria-label="Tøm adressesøket">
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </label>
      {showList ? (
        <ul id={listId} role="listbox" aria-label="Adresser" className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-border bg-card py-1 shadow-float">
          {answer.failed ? (
            <li className="px-3 py-2.5 text-sm text-muted-foreground">Adressesøket svarer ikke nå. Prøv igjen, eller klikk i kartet.</li>
          ) : hits.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-muted-foreground">Fant ingen adresse.</li>
          ) : (
            hits.map((hit, index) => (
              <li
                key={`${hit.address}:${hit.postcode}:${hit.lat}`}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => choose(hit)}
                onPointerEnter={() => setActive(index)}
                className={cn("flex cursor-pointer items-center gap-3 px-3 py-2", index === active && "bg-muted")}
              >
                <MapPin className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink">{hit.address}</span>
                  <span className="block truncate text-xs text-muted-foreground">{[[hit.postcode, hit.place].filter(Boolean).join(" "), hit.municipality].filter(Boolean).join(" · ")}</span>
                </span>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
