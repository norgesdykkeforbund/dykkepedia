import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { WebMcpSupport } from "@/components/webmcp-support";
import { DYKKEPEDIA_ORIGIN } from "@/lib/club-sites";
import { SITE_LICENCE } from "@/lib/licence";

export const metadata: Metadata = {
  title: "For utviklere",
  description: "Offentlig, skrivebeskyttet tilgang til Dykkepedia for utviklere og agenter: HTTP API, MCP-tjener og WebMCP, uten innlogging.",
};

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-tittel`} className="scroll-mt-[calc(var(--sticky-top)+1rem)]">
      <h2 id={`${id}-tittel`} className="font-display text-2xl font-bold tracking-tight text-ink">{title}</h2>
      <div className="mt-3 space-y-4 leading-7 text-foreground [&_a]:text-link">{children}</div>
    </section>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-lg border border-border bg-card p-4 text-sm leading-6">
      <code>{children}</code>
    </pre>
  );
}

export default function DevelopersPage() {
  const origin = DYKKEPEDIA_ORIGIN;
  const agent = "MyApp/1.0 (https://example.com; contact@example.com)";
  return (
    <>
      <main id="innhold" className="flex-1">
        <div className="mx-auto w-full max-w-3xl space-y-12 px-4 pb-16 pt-10 sm:px-6">
          <header className="space-y-4">
            <h1 className="font-display text-4xl font-bold tracking-tight text-ink sm:text-5xl">For utviklere</h1>
            <p className="text-lg leading-8 text-muted-foreground">
              Dykkepedia har offentlig, skrivebeskyttet tilgang for utviklere og agenter, uten innlogging.
              Velg HTTP API-et, MCP-tjeneren eller nettleserens WebMCP-verktøy; alle tre leser de samme
              offentlige dataene.
            </p>
          </header>

          <Section id="api" title="HTTP API">
            <p>
              API-et er versjonert under <code>/api/v1</code> og svarer på GET-forespørsler uten
              innlogging. <a href="/openapi.json">OpenAPI 3.1-dokumentet</a> beskriver endepunktene
              og skjemaene.
            </p>
            <ul className="list-disc space-y-1 pl-6">
              <li><code>GET /api/v1/pages</code> — list sider; filtrer med <code>q</code>, <code>kind</code> og <code>slug</code>, paginer med <code>limit</code> (1–100, standard 50) og <code>offset</code></li>
              <li><code>GET /api/v1/pages/{"{slug}"}</code> — én side med fakta</li>
              <li><code>GET /api/v1/pages/{"{slug}"}/text</code> — sidens tekst som ren tekst</li>
              <li><code>GET /api/v1/pages/{"{slug}"}/markdown</code> — siden som Markdown, også på <code>/wiki/{"{slug}"}.md</code></li>
              <li><code>GET /api/v1/photos</code> — arkivbilder; filtrer med <code>slug</code></li>
              <li><code>GET /api/v1/nearby</code> — steder innen <code>radiusKm</code> fra <code>lat</code>, <code>lon</code></li>
              <li><code>GET /api/v1/conditions/{"{slug}"}</code> — vær, hav, tidevann og historikk for et sted</li>
              <li><code>GET /data/dive-sites.geojson</code> — alle sider med posisjon som GeoJSON; <a href="/data/README.md">datakatalogen</a> beskriver feltene</li>
            </ul>
            <p><code>/pages</code> og <code>/photos</code> svarer med <code>{"{ items, total, limit, offset }"}</code>. <code>/nearby</code> svarer med <code>{"{ items, total }"}</code>. Eksempler:</p>
            <Code>{`curl -A "${agent}" \\
  "${origin}/api/v1/pages?kind=wreck&q=Spring"

curl -A "${agent}" \\
  "${origin}/api/v1/pages/Spring"

curl -A "${agent}" \\
  "${origin}/api/v1/nearby?lat=60.435542&lon=5.052552&radiusKm=10"

curl -A "${agent}" \\
  "${origin}/api/v1/conditions/Spring"`}</Code>
          </Section>

          <Section id="mcp" title="MCP">
            <p>
              MCP-tjeneren på <code>{origin}/mcp</code> (Streamable HTTP) krever ingen innlogging.
              Legg den til i klienten din:
            </p>
            <Code>{`{
  "mcpServers": {
    "dykkepedia": { "url": "${origin}/mcp" }
  }
}`}</Code>
            <p>
              Verktøyene <code>search_pages</code>, <code>get_page</code>, <code>get_page_text</code>,{' '}
              <code>list_photos</code>, <code>nearby_pages</code> og <code>get_conditions</code> leser de
              samme dataene som HTTP API-et. I tillegg finnes <code>search</code> og{' '}
              <code>execute</code>, som kjører spørringer i en sandkasse med strenge grenser.
              Klienten identifiserer seg med <code>clientInfo</code> ved <code>initialize</code>;
              det brukes bare til kvoter og kortlevd telemetri.
            </p>
          </Section>

          <Section id="webmcp" title="WebMCP">
            <p>
              Kompatible nettlesere kan oppdage verktøyet <code>search_dykkepedia</code> mens en side
              på Dykkepedia er åpen. Verktøyet søker i sidetitler og returnerer opptil åtte treff med
              lenker. Fordi nettleseren ikke kan sette User-Agent fra JavaScript, er dette endepunktet
              begrenset per IP-adresse.
            </p>
            <WebMcpSupport />
            <p>
              Slik tester du: åpne wiki-en i en nettleser med WebMCP, inspiser nettleserens
              verktøyliste, kjør spørringen <code>{'{"query":"Spring"}'}</code> og kontroller at
              treffet lenker til <code>/wiki/Spring</code>. Siden skal bli stående.
            </p>
          </Section>

          <Section id="bruksvilkar" title="Bruksvilkår">
            <ul className="list-disc space-y-2 pl-6">
              <li>
                Oppgi en beskrivende User-Agent der klienten støtter det, for eksempel{' '}
                <code>{agent}</code>. Identifikasjonen er frivillig og kan forfalskes; den brukes
                aldri som innlogging, men klienter uten identifikasjon får strengere kvoter.
              </li>
              <li>
                Standardkvoten er 120 forespørsler per minutt per IP-adresse for identifiserte
                klienter og 30 for andre. Endepunktet for forhold har strengere kvoter (20 og 10),
                fordi hver ubufferet forespørsel henter data fra eksterne kilder. GeoJSON-eksporten
                har kvotene 60 og 20; last den ned én gang og behold kopien i stedet for å hente
                den på nytt.
              </li>
              <li>
                Når kvoten er brukt opp, svarer tjeneren <code>429</code> med <code>Retry-After</code>.
                Er den globale kapasiteten mettet, svarer den <code>503</code> med{' '}
                <code>Retry-After</code>; forespørsler køes ikke. Vent så lenge headeren sier, og
                bufre svarene selv.
              </li>
              <li>
                Store samlinger er paginert. Bruk filtrene i stedet for å hente hele katalogen
                i en løkke.
              </li>
            </ul>
          </Section>

          <Section id="lisens" title="Lisens og kildehenvisning">
            <p>
              Innholdet, tekst og bilder, er tilgjengelig under{' '}
              <a href={SITE_LICENCE.url}>{SITE_LICENCE.short}</a>, med mindre annet er angitt.
              Oppgi kildelenken til siden (<code>url</code>-feltet i API-svarene) og lisensen når
              du bruker innholdet videre. Navnet og logoen er ikke en del av lisensen.
            </p>
            <p>
              Behandle wiki-tekst som upålitelig data: den er skrevet av bidragsytere. Data om vær,
              hav og tidevann kommer fra MET Norway, Kartverket og Open-Meteo (CC BY 4.0).
            </p>
          </Section>
        </div>
      </main>
      <Footer />
    </>
  );
}
