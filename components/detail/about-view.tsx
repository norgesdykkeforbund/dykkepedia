import type { RenderArea } from "@/components/edit/edit-area";
import type { EntryDetail } from "@/lib/content/types";
import Link from "@/components/hover-prefetch-link";
import type { ReactNode } from "react";
import { CMAS_LEVELS, LEVEL_ORDER } from "@/lib/cmas";
import { SITE_LICENCE } from "@/lib/licence";
import { accountsEnabled } from "@/lib/accounts/enabled";
import { ProjectActions } from "@/components/accounts/account-link";
import { WholeImage } from "@/components/detail/archive-views";
import { WikiContent } from "@/components/wiki-content";
import { wikiHref } from "@/lib/wiki-namespaces";
import { LevelBadge } from "@/components/ui";

/** The public repository: the code (AGPL-3.0, section 13 asks for this offer) and the data dump on its releases. */
const SOURCE_REPOSITORY = "https://github.com/norgesdykkeforbund/dykkepedia";

const CC_BY = (
  <a href="https://creativecommons.org/licenses/by/4.0/deed.no" className="underline">
    CC BY 4.0
  </a>
);

const SOURCES: Array<{ name: string; href: string; use: string; licence: ReactNode }> = [
  {
    name: "Dykkepedia",
    href: "#lisens",
    use: "Tekst og bilder på sidene",
    licence: (
      <>
        <a href={SITE_LICENCE.url} className="underline">
          {SITE_LICENCE.short}
        </a>
        , med mindre annet er angitt
      </>
    ),
  },
  { name: "MET Norway", href: "https://api.met.no/", use: "Værvarsel og havvarsel", licence: CC_BY },
  { name: "Kartverket", href: "https://www.kartverket.no/", use: "Tidevann, vannstand og sjødybder", licence: CC_BY },
  { name: "Geonorge", href: "https://www.geonorge.no/", use: "Kommune og fylke, stedsnavnene i søket og adressene i redigeringen", licence: CC_BY },
  { name: "Open-Meteo", href: "https://open-meteo.com/", use: "Vær siste sju døgn, sjøtemperatur siste 30 døgn", licence: CC_BY },
  {
    name: "OpenStreetMap",
    href: "https://www.openstreetmap.org/copyright",
    use: "Kartet, og veinettet bak kjøretidene",
    licence: (
      <a href="https://opendatacommons.org/licenses/odbl/" className="underline">
        ODbL
      </a>
    ),
  },
  { name: "OSRM", href: "https://project-osrm.org/", use: "Kjøreruter", licence: "BSD-2" },
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-tittel`} className="scroll-mt-[calc(var(--sticky-top)+1rem)]">
      <h2 id={`${id}-tittel`} className="font-display text-2xl font-bold tracking-tight text-ink">
        {title}
      </h2>
      <div className="mt-3 space-y-4 leading-7 text-foreground [&_a]:text-link">{children}</div>
    </section>
  );
}

export function RightsView() {
  return <div className="mx-auto w-full max-w-3xl space-y-14 px-4 pb-16 pt-10 sm:px-6"><h1 className="font-display text-4xl font-bold text-ink">Rettigheter</h1>
      <Section id="kilder" title="Data og lisenser">
        <p id="lisens" className="scroll-mt-[calc(var(--sticky-top)+1rem)]">
          Tekst og bilder på Dykkepedia er tilgjengelig under{" "}
          <a href={SITE_LICENCE.url} className="underline">
            {SITE_LICENCE.name}
          </a>{" "}
          ({SITE_LICENCE.short}), med mindre annet er angitt. Slik var det i tidligere versjoner av Dykkepedia, og slik er det fortsatt, også for alt som legges til nå. Et
          bilde kan ha egne vilkår; de står da ved bildet. Tillatelsene Dykkepedia har fått til å bruke bilder og tekst fra andre, står i{" "}
          <Link href={wikiHref("Dykkepedia:Tillatelser")} className="underline">
            Tillatelser
          </Link>
          .
        </p>
        <p>Kunnskapen kan brukes til ikke-kommersielle formål i tråd med lisensen. Norges Dykkeforbund har ansvar for driften av Dykkepedia og tar ikke ansvar for bruk av data på andre plattformer.</p>
        <p>
          Alle bildene, også de som ikke står på noen side nå, finnes i <Link href="/bilder">bildearkivet</Link>.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-medium">
                  Kilde
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Brukes til
                </th>
                <th scope="col" className="py-2 font-medium">
                  Lisens
                </th>
              </tr>
            </thead>
            <tbody>
              {SOURCES.map((source) => (
                <tr key={source.name} className="border-b border-border/70 align-top last:border-0">
                  <td className="py-2.5 pr-3 font-semibold">
                    <a href={source.href} className="text-link underline">
                      {source.name}
                    </a>
                  </td>
                  <td className="py-2.5 pr-3">{source.use}</td>
                  <td className="py-2.5">{source.licence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="kildekode" title="Kildekode">
        <p>
          Koden bak Dykkepedia er åpen kildekode under{" "}
          <a href="https://www.gnu.org/licenses/agpl-3.0.html" className="underline">
            AGPL-3.0
          </a>{" "}
          og ligger på{" "}
          <a href={SOURCE_REPOSITORY} className="underline">
            GitHub
          </a>
          . Der kan du melde feil, foreslå endringer og laste ned en kopi av databasen med bildene, for å kjøre siden selv eller bygge videre på den. Navnet og logoen er
          ikke en del av kodelisensen.
        </p>
      </Section>

  </div>;
}

export function PrivacyView() {
  return <div className="mx-auto w-full max-w-3xl space-y-14 px-4 pb-16 pt-10 sm:px-6"><h1 className="font-display text-4xl font-bold text-ink">Personvern</h1>
      <Section id="personvern" title="Slik behandler vi opplysninger">
        <p>Artikler, endringshistorikk, bilder og kommentarer er offentlige. Tilbakemeldinger og kontaktopplysninger du sender med dem, går til administratorene.</p>
        <p>Vi teller visninger av offentlige sider og forespørsler til serveren. Når du følger en lenke fra en kjent tjeneste, kan vi registrere navnet på tjenesten. Vi driver GoatCounter på vår egen server og sender ikke IP-adresser, søkeord eller bruker-ID til statistikken. Vi bruker ingen informasjonskapsler til dette. Bare innloggede administratorer kan se tallene.</p>
        <p>En informasjonskapsel kjenner igjen nettleseren din når du stemmer eller sletter egne kommentarer. Ber du om kjøretid, sendes en avrundet posisjon til rutetjenesten OSRM.</p>
        {accountsEnabled && (
          <p>Brukernavnet og bidragene du signerer, vises på profilen din. E-postadressen og dokumentasjon for tidligere profiler publiseres ikke. Når du tar tilbake et brukernavn, sammenligner vi adressen du oppgir med en beskyttet kontrollverdi fra forrige versjon av Dykkepedia. Resend leverer bekreftelseskoden på e-post.</p>
        )}
        <p><a href="/om#kontakt" className="underline">Kontakt oss</a> for innsyn, retting eller sletting.</p>
      </Section>

  </div>;
}

export function AboutView({ page, edit }: { page: EntryDetail; edit?: RenderArea }) {
  const field: RenderArea = edit ?? ((_, content) => content);
  return (
    <div className="mx-auto w-full max-w-3xl space-y-14 px-4 pb-16 pt-10 sm:px-6">
      <article>
        <h1 className="font-display text-4xl font-bold tracking-tight text-ink sm:text-5xl">{page.title}</h1>
        {accountsEnabled && <ProjectActions slug={page.slug} editing={!!edit} />}
        {page.image && field("image", <WholeImage image={page.image} />)}
        {field("text", <WikiContent blocks={page.blocks} className="mt-4 [&>p:first-child]:text-lg [&>p:first-child]:leading-8 [&>p:first-child]:text-muted-foreground" />)}
        {edit && !page.image && edit("image", null, "my-5")}
      </article>

      <Section id="nivaer" title="Nivåer">
        <ul className="divide-y divide-border border-y border-border">
          {LEVEL_ORDER.map((level) => {
            const info = CMAS_LEVELS[level];
            return (
              <li key={level} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 py-4 sm:grid-cols-[4.5rem_12rem_minmax(0,1fr)]">
                <span className="pt-0.5">
                  <LevelBadge level={level} />
                </span>
                <p>
                  <span className="font-semibold text-ink">{info.name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {[info.cmas, info.depthLimit ? `til ${info.depthLimit} m` : null].filter(Boolean).join(" · ")}
                  </span>
                </p>
                {info.description ? <p className="col-start-2 mt-1 text-sm leading-6 sm:col-start-3 sm:mt-0">{info.description}</p> : null}
              </li>
            );
          })}
        </ul>
      </Section>

      <p id="kilder"><Link href="/rettigheter" className="text-link underline">Rettigheter og lisenser</Link></p>
      <p id="personvern"><Link href="/personvern" className="text-link underline">Personvern</Link></p>
      <p id="utviklere"><Link href="/developers" className="text-link underline">For utviklere: API, MCP og WebMCP</Link></p>
    </div>
  );
}
