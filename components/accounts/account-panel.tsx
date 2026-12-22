"use client";

import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { KeyRound, Mail, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { wikiHref } from "@/lib/wiki-namespaces";

type State = {
  user: { id: string; name: string; admin: boolean; email: string | null } | null;
  keys?: { id: string; current: boolean; created: number }[];
  claim?: { id: string; slug: string; status: "approved" | "pending" | "rejected" | "revoked" };
};

const field = "block mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base font-normal focus:outline-ring";
const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
const link = "text-sm font-semibold text-link underline underline-offset-2";
const card = "grid min-w-0 gap-4 rounded-2xl border border-border bg-card p-5 text-sm shadow-panel sm:p-6";
const title = "flex items-center gap-2 font-display text-xl font-bold text-ink";

async function post(action: string, data: object = {}) {
  const response = await fetch("/api/konto", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action, ...data }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Prøv igjen.");
  return result;
}

export function AccountPanel({ requested, claiming }: { requested: string; claiming: boolean }) {
  const [state, setState] = useState<State>();
  const [mode, setMode] = useState<"login" | "register" | "request-invite" | "request" | "recover">("login");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const alert = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) alert.current?.scrollIntoView({ block: "nearest" });
  }, [error]);
  const [verifying, setVerifying] = useState(false);
  const [oldName, setOldName] = useState(requested);
  async function refresh() {
    const response = await fetch("/api/konto", { cache: "no-store" });
    if (!response.ok) throw new Error("Kunne ikke hente konto.");
    setState(await response.json());
  }
  useEffect(() => {
    void refresh().catch(() => setError("Kunne ikke hente konto."));
  }, []);
  async function run(action: string, value = "", evidence = "", invitation?: string) {
    setError("");
    setBusy(true);
    try {
      if (["register", "login", "add", "recover"].includes(action)) {
        if (!window.PublicKeyCredential) throw new Error("Nettleseren støtter ikke passnøkler her.");
        const { options } = await post(action, { value, invitation });
        const response = await (action === "login" ? startAuthentication({ optionsJSON: options }) : startRegistration({ optionsJSON: options }));
        await post("finish", { response });
        setMode("login");
        setVerifying(false);
      } else {
        if (action === "request-invite") {
          await post(action, { value, profile: oldName });
          setSent(true);
          setMode("login");
          return;
        }
        await post(action, { value, evidence });
        if (action === "request") setMode("recover");
        if (action === "logout") {
          location.replace("/konto");
          return;
        }
        setVerifying(action === "email");
      }
      await refresh();
    } catch (e) {
      setError(e instanceof Error && e.name === "Error" ? e.message : "Handlingen ble avbrutt. Prøv igjen.");
    } finally {
      setBusy(false);
    }
  }
  const user = state?.user;
  const claim = state?.claim;
  const choose = (next: typeof mode) => {
    setError("");
    setMode(next);
  };
  const email = (
    <label>
      E-postadresse
      <input required className={field} name="value" type="email" autoComplete="email" maxLength={254} />
    </label>
  );
  const code = (
    <label>
      Engangskode
      <input required className={field} name="value" autoComplete="one-time-code" spellCheck={false} />
    </label>
  );
  const accountTitle = {
    register: claiming ? "Opprett konto" : "Opprett profil",
    login: claiming ? "Knytt til tidligere profil" : "Logg inn",
    "request-invite": "Be om invitasjon",
    request: "Få tilgang igjen",
    recover: "Få tilgang igjen",
  };
  const previousName = (
    <label>
      Tidligere brukernavn
      <input
        required={Boolean(user) || mode === "request-invite"}
        autoComplete="off"
        className={field}
        value={oldName}
        onChange={(e) => setOldName(e.target.value)}
        maxLength={100}
      />
    </label>
  );
  const application = (
    <section className={card}>
      <h2 className={title}>
        <UserRound size={19} /> {claim ? "Tidligere profil" : "Knytt til tidligere profil"}
      </h2>
      {claim && (
        <p>
          <a href={wikiHref(claim.slug)} className={link}>
            {claim.slug.replaceAll("_", " ")}
          </a>{" "}
          · {{ pending: "Til vurdering", approved: "Tilknyttet", rejected: "Avslått", revoked: "Kobling fjernet" }[claim.status]}
        </p>
      )}
      {claim?.status === "pending" && <p className="break-all text-muted-foreground">Referanse {claim.id}</p>}
      {claim?.status !== "pending" && claim?.status !== "approved" && (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run("claim", oldName, String(new FormData(e.currentTarget).get("evidence")));
          }}
        >
          {previousName}
          <label>
            Hvordan kan vi bekrefte at profilen er din?
            <textarea required name="evidence" className={field} rows={3} minLength={10} maxLength={1000} />
          </label>
          <p className="text-muted-foreground">Kun administratorer ser søknaden. Godkjente koblinger er offentlige. Ikke send passord eller legitimasjon.</p>
          <button className={primary}>Send søknad</button>
        </form>
      )}
    </section>
  );
  return (
    <fieldset disabled={busy} className="min-w-0 space-y-5">
      <h1 className="break-words font-display text-3xl font-bold tracking-tight text-ink">{user?.name ?? accountTitle[mode]}</h1>
      {error && (
        <p ref={alert} role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger-ink">
          {error}
        </p>
      )}
      {!state ? null : !user ? (
        <>
          <form
            key={mode}
            className={card}
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              void run(mode, String(data.get("value") ?? ""), "", mode === "register" ? String(data.get("invitation") ?? "") : undefined);
            }}
          >
            {claiming && mode === "login" && (
              <>
                {sent ? (
                  <p role="status">Forespørselen er sendt. Hvis den godkjennes, får du en invitasjonskode på e-post.</p>
                ) : (
                  <>
                    <p>Logg inn med passnøkkel eller be om en invitasjon til å opprette konto. En administrator må bekrefte at profilen er din.</p>
                    <button type="button" className={link} onClick={() => choose("request-invite")}>
                      Be om invitasjon
                    </button>
                  </>
                )}
                {previousName}
              </>
            )}
            {mode === "request-invite" && (
              <>
                {previousName}
                {email}
                <p className="text-muted-foreground">
                  Bare administratorer ser forespørselen og e-postadressen. Invitasjonen lar deg opprette en konto.
                  Deretter kan du søke om å knytte profilen til kontoen.
                </p>
              </>
            )}
            {mode === "register" && (
              <>
                <label>
                  Invitasjonskode
                  <input required className={field} name="invitation" autoComplete="one-time-code" spellCheck={false} autoCapitalize="none" />
                </label>
                <label>
                  {claiming ? "Nytt brukernavn" : "Brukernavn"}
                  <input required className={field} name="value" autoComplete="username" minLength={3} maxLength={32} />
                </label>
                <p className="text-muted-foreground">Navnet vises i historikken. Tidligere brukernavn er reservert.</p>
              </>
            )}
            {mode === "request" && email}
            {mode === "recover" && (
              <>
                <p>Hvis adressen er registrert, får du en kode som varer i 15 minutter. En ny passnøkkel erstatter alle de gamle.</p>
                {code}
              </>
            )}
            <button className={primary}>
              {mode === "request" || mode === "request-invite" ? <Mail size={17} /> : <KeyRound size={17} />}
              {{
                login: claiming ? "Logg inn for å søke" : "Logg inn med passnøkkel",
                register: "Opprett passnøkkel",
                "request-invite": "Send forespørsel",
                request: "Send kode",
                recover: "Lag ny passnøkkel",
              }[mode]}
            </button>
            {mode === "login" ? (
              <div className="flex flex-wrap justify-between gap-3">
                <button type="button" className={link} onClick={() => choose("register")}>
                  Jeg har en invitasjon
                </button>
                <button type="button" className={link} onClick={() => choose("request")}>
                  Mistet passnøkkelen?
                </button>
              </div>
            ) : (
              <button type="button" className={link} onClick={() => choose("login")}>
                Tilbake til innlogging
              </button>
            )}
          </form>
          {mode === "login" && !claiming && (
            <a className={link + " flex items-center justify-center gap-2 py-2"} href="/konto?profil=1">
              <UserRound size={17} aria-hidden /> Knytt til tidligere profil
            </a>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-4">
            <a className={link} href={wikiHref("Bruker:" + user.name.replaceAll(" ", "_"))}>
              Se profil
            </a>
            {user.admin && (
              <a className={link} href="/moderering">
                Moderering
              </a>
            )}
            <button className={link + " ml-auto"} onClick={() => run("logout")}>
              Logg ut
            </button>
          </div>
          {claiming || claim ? (
            application
          ) : (
            <a className={link + " flex items-center gap-2"} href="/konto?profil=1">
              <UserRound size={17} aria-hidden /> Knytt til tidligere profil
            </a>
          )}
          <section className={card}>
            <h2 className={title}>
              <KeyRound size={19} /> Passnøkler
            </h2>
            {state.keys?.map((key) => (
              <div key={key.id} className="flex justify-between gap-2">
                <span>{new Date(key.created).toLocaleString("nb-NO")}</span>
                {key.current ? (
                  <span className="text-muted-foreground">I bruk</span>
                ) : (
                  <button className={link} onClick={() => window.confirm("Fjern passnøkkelen?") && run("revoke", key.id)}>
                    Fjern
                  </button>
                )}
              </div>
            ))}
            <button className={primary} onClick={() => run("add")}>
              Legg til passnøkkel
            </button>
            {user.admin && <p>Administratorer trenger en reservepassnøkkel på en annen enhet.</p>}
          </section>
          {!user.admin && (
            <form
              className={card}
              key={String(verifying) + user.email}
              onSubmit={(e) => {
                e.preventDefault();
                void run(verifying ? "verify" : "email", String(new FormData(e.currentTarget).get("value")));
              }}
            >
              <h2 className={title}>
                <Mail size={19} /> Gjenoppretting {user.email ? null : "(valgfritt)"}
              </h2>
              {user.email ? <p className="break-all">{user.email} · Bekreftet</p> : <p>Uten e-post trenger du en reservepassnøkkel.</p>}
              {verifying ? (
                <>
                  {code}
                  <p className="text-muted-foreground">Koden er gyldig i 15 minutter.</p>
                </>
              ) : (
                email
              )}
              <button className={primary}>{verifying ? "Bekreft e-post" : "Send bekreftelseskode"}</button>
              {verifying ? (
                <button type="button" className={link} onClick={() => setVerifying(false)}>
                  Avbryt
                </button>
              ) : (
                user.email && (
                  <button type="button" className={link} onClick={() => window.confirm("Fjern e-postadressen?") && run("remove-email")}>
                    Fjern e-postadresse
                  </button>
                )
              )}
            </form>
          )}
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer">Konto-ID</summary>
            <p className="mt-2 break-all">{user.id}</p>
          </details>
        </>
      )}
    </fieldset>
  );
}
