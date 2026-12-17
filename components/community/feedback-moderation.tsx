"use client";

import { legacyHeaders } from "./moderation-headers";
import Link from "@/components/hover-prefetch-link";
import { useEffect, useState } from "react";
import { formatPagePath } from "@/lib/format";
import { cn } from "@/lib/utils";

type Feedback = { id: number; body: string; email: string | null; page: string | null; createdAt: string; handled: boolean };

const API = "/api/moderering/tilbakemelding";
const when = new Intl.DateTimeFormat("nb-NO", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Oslo" });

/** For administrators: feedback from «Gi tilbakemelding», newest first, each marked handled or not. */
export function FeedbackModeration() {
  const [items, setItems] = useState<Feedback[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch(API, { headers: legacyHeaders() })
      .then(async (response) => {
        const data = (await response.json().catch(() => ({}))) as { feedback?: Feedback[]; error?: string };
        if (!live) return;
        if (response.ok && data.feedback) setItems(data.feedback);
        else setError(data.error ?? "Kunne ikke hente tilbakemeldingene.");
      })
      .catch(() => live && setError("Kunne ikke hente tilbakemeldingene."));
    return () => {
      live = false;
    };
  }, []);

  const toggle = async (item: Feedback) => {
    const response = await fetch(API, {
      method: "POST",
      headers: { "content-type": "application/json", ...legacyHeaders() },
      body: JSON.stringify({ id: item.id, handled: !item.handled }),
    });
    if (response.ok) setItems((current) => (current ?? []).map((other) => (other.id === item.id ? { ...other, handled: !item.handled } : other)));
    else setError(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "Kunne ikke endre tilbakemeldingen.");
  };

  return (
    <section aria-labelledby="tilbakemeldinger" className="mt-6">
      <h2 id="tilbakemeldinger" className="font-display text-2xl font-bold tracking-tight text-ink">
        Tilbakemeldinger
      </h2>
      {items === null ? (
        error ? null : <p className="mt-4 text-sm text-muted-foreground">Henter tilbakemeldinger …</p>
      ) : items.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Ingen tilbakemeldinger ennå.</p>
      ) : (
        <ol className="mt-4 divide-y divide-border border-y border-border">
          {items.map((item) => (
            <li key={item.id} className={cn("py-3", item.handled && "opacity-60")}>
              <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                {item.page ? (
                  <Link href={item.page} className="font-semibold text-link underline">
                    {formatPagePath(item.page)}
                  </Link>
                ) : (
                  <span className="font-semibold text-ink">Uten side</span>
                )}
                {item.email ? (
                  <a href={`mailto:${item.email}`} className="break-all text-link underline">
                    {item.email}
                  </a>
                ) : (
                  <span className="text-muted-foreground">Uten e-post</span>
                )}
                <time dateTime={item.createdAt} className="text-xs text-muted-foreground tabular">
                  {when.format(new Date(item.createdAt))}
                </time>
                {item.handled ? <span className="rounded bg-muted px-1.5 text-xs font-semibold">Behandlet</span> : null}
                <button type="button" onClick={() => toggle(item)} className="ml-auto h-8 rounded-lg border border-border bg-card px-3 text-xs font-semibold hover:bg-muted">
                  {item.handled ? "Merk som ubehandlet" : "Merk som behandlet"}
                </button>
              </p>
              <p className="mt-1 whitespace-pre-line break-words text-sm leading-6">{item.body}</p>
            </li>
          ))}
        </ol>
      )}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-danger-ink">
          {error}
        </p>
      ) : null}
    </section>
  );
}
