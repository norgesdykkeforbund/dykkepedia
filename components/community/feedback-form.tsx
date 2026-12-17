"use client";

import Link from "@/components/hover-prefetch-link";
import { useEffect, useId, useRef, useState } from "react";
import { formatPagePath } from "@/lib/format";

/**
 * The «Gi tilbakemelding» form. `page` is where the link was clicked; it goes along with the message.
 * In the popover (`components/feedback-popover.tsx`, `onClose` given) it is smaller, with an h2, and the
 * page is named rather than linked, since the reader is on it; the thank-you closes the popover.
 */
export function FeedbackForm({ page, maxLength, onClose, onSent }: { page: string | null; maxLength: number; onClose?: () => void; onSent?: () => void }) {
  const ids = { body: useId(), email: useId(), emailHint: useId(), trap: useId() };
  const [body, setBody] = useState("");
  const [email, setEmail] = useState("");
  const [trap, setTrap] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const thanks = useRef<HTMLHeadingElement>(null);
  const inPopover = onClose !== undefined;
  const Heading = inPopover ? "h2" : "h1";
  const heading = `font-display font-bold tracking-tight text-ink ${inPopover ? "pr-8 text-xl" : "text-3xl"}`;

  useEffect(() => {
    if (sent) thanks.current?.focus();
  }, [sent]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (body.trim().length < 2) return setError("Skriv en melding.");
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/tilbakemelding", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body, email, page, website: trap }),
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) throw new Error(data.error ?? "Kunne ikke sende tilbakemeldingen.");
      setSent(true);
      onSent?.();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Kunne ikke sende tilbakemeldingen.");
    } finally {
      setBusy(false);
    }
  };

  const back = !page ? null : inPopover ? (
    <span className="font-semibold text-ink">{formatPagePath(page)}</span>
  ) : (
    <Link href={page} className="font-semibold text-link underline">
      {formatPagePath(page)}
    </Link>
  );

  if (sent) {
    return (
      <div>
        <Heading ref={thanks} tabIndex={-1} className={`${heading} focus:outline-none`}>
          Takk for tilbakemeldingen
        </Heading>
        {inPopover ? (
          <button type="button" onClick={onClose} className="mt-5 h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
            Lukk
          </button>
        ) : (
          <p className="mt-6 text-sm">{back ? <>Tilbake til {back}</> : <Link href="/" className="font-semibold text-link underline">Til kartet</Link>}</p>
        )}
      </div>
    );
  }

  return (
    <div>
      <Heading className={heading}>Gi tilbakemelding</Heading>

      <form onSubmit={send} className={`grid gap-4 ${inPopover ? "mt-4" : "mt-6"}`}>
        {back ? <p className="text-sm text-muted-foreground">Sendes fra {back}</p> : null}
        <div className="grid gap-1">
          <label htmlFor={ids.body} className="text-sm font-semibold text-ink">
            Melding
          </label>
          <textarea
            id={ids.body}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            required
            rows={inPopover ? 4 : 6}
            maxLength={maxLength}
            className="resize-y rounded-lg border border-border bg-card p-3 text-[15px] focus:border-ring focus:outline-none"
          />
          {body.length > maxLength - 200 ? <p className="text-right text-xs text-muted-foreground tabular">{maxLength - body.length} tegn igjen</p> : null}
        </div>
        <div className="grid gap-1">
          <label htmlFor={ids.email} className="text-sm font-semibold text-ink">
            E-post (valgfritt)
          </label>
          <input
            id={ids.email}
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            aria-describedby={ids.emailHint}
            className="h-10 rounded-lg border border-border bg-card px-3 text-sm focus:border-ring focus:outline-none sm:max-w-sm"
          />
          <p id={ids.emailHint} className="text-xs text-muted-foreground">
            Brukes bare til å svare deg, og vises ikke for andre.
          </p>
        </div>
        <div aria-hidden className="absolute -left-[9999px] size-px overflow-hidden">
          <label htmlFor={ids.trap}>Ikke fyll ut</label>
          <input id={ids.trap} tabIndex={-1} autoComplete="off" value={trap} onChange={(event) => setTrap(event.target.value)} />
        </div>
        <div>
          <button type="submit" disabled={busy} className="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
            {busy ? "Sender …" : "Send"}
          </button>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-danger-ink">
            {error}
          </p>
        ) : null}
        <noscript>
          <p className="text-sm text-danger-ink">Skjemaet trenger JavaScript for å sende.</p>
        </noscript>
      </form>
    </div>
  );
}
