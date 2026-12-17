"use client";

import { useEffect, useState } from "react";
import { wikiHref } from "@/lib/wiki-namespaces";

type Claim = { id: string; name: string; slug: string; evidence: string; status: "pending" | "approved" };

export function ClaimReview() {
  const [claims, setClaims] = useState<Claim[]>([]);
  const [error, setError] = useState("");
  async function load() {
    const response = await fetch("/api/moderering/krav", { cache: "no-store" });
    if (!response.ok) throw new Error();
    setClaims((await response.json()).claims);
  }
  useEffect(() => {
    void load().catch(() => setError("Kunne ikke hente søknader."));
  }, []);
  async function decide(claim: Claim, status: string) {
    const prompt =
      status === "approved"
        ? "Har du bekreftet identiteten uavhengig av opplysningene i søknaden?"
        : status === "revoked"
          ? "Fjern koblingen?"
          : "Avslå søknaden?";
    if (!window.confirm(prompt)) return;
    setError("");
    try {
      const result = await fetch("/api/moderering/krav", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: claim.id, status }),
      });
      if (!result.ok) setError((await result.json()).error);
      await load();
    } catch {
      setError("Kunne ikke lagre avgjørelsen.");
    }
  }
  return (
    <section className="my-8">
      <h2 className="font-display text-2xl font-bold text-ink">Tidligere profiler</h2>
      {error && (
        <p role="alert" className="text-danger-ink">
          {error}
        </p>
      )}
      {!claims.length && <p className="mt-2 text-muted-foreground">Ingen søknader.</p>}
      {claims.map((claim) => (
        <article key={claim.id} className="mt-3 space-y-3 rounded-xl border border-border bg-card p-4 text-sm">
          <p>
            <strong>{claim.name}</strong> ·{" "}
            <a className="text-link underline" href={wikiHref(claim.slug)}>
              {claim.slug.replaceAll("_", " ")}
            </a>
          </p>
          <p className="whitespace-pre-wrap break-words">{claim.evidence}</p>
          <p className="break-all text-xs text-muted-foreground">Referanse {claim.id}</p>
          <div className="flex gap-4 font-semibold">
            {claim.status === "pending" ? (
              <>
                <button className="text-link" onClick={() => decide(claim, "approved")}>
                  Godkjenn
                </button>
                <button className="text-danger-ink" onClick={() => decide(claim, "rejected")}>
                  Avslå
                </button>
              </>
            ) : (
              <button className="text-danger-ink" onClick={() => decide(claim, "revoked")}>
                Fjern kobling
              </button>
            )}
          </div>
        </article>
      ))}
    </section>
  );
}
