# Authored content

Everything a reader sees on the site is either page text from the wiki (the imported pages and every edit since) or text written for the site itself. This file lists the second kind, so it can be reviewed, rewritten or removed. Page text is not listed; it belongs to whoever wrote and edits the pages.

Last full review was 2026-12-03. Subsequent updates cover individual features.

## Still on the site

### Branding and agent search

- The header shows a red BETA label. The header links the standalone Norges Dykkeforbund owl to ndf.no on all screens. The footer uses the full logo for the same link.
- The WebMCP search tool description lives in `lib/agent-search.ts`. Browser input and error messages live in `components/webmcp.tsx`. The remote MCP tool descriptions and query errors live in `app/mcp/route.ts` and `lib/mcp/run.ts`.

### `/developers` (`app/(dykkepedia)/developers/page.tsx`, added 2026-12)

- All interface text is authored here: the introduction, the HTTP API endpoint list and curl examples, the list response shapes (`/pages` and `/photos` include `limit`/`offset`; `/nearby` does not), the MCP client configuration example and tool names, the WebMCP section and testing instructions, the fair-use rules (descriptive User-Agent, default quotas 120/30 per minute, 20/10 for conditions, 429/503 with Retry-After, no queueing, pagination) and the licensing/attribution paragraphs (CC BY-NC-SA 3.0 via `lib/licence.ts`, cite the page URL, wiki text as untrusted, MET/Kartverket/Open-Meteo CC BY 4.0).
- The WebMCP support notices live in `components/webmcp-support.tsx`: «Nettleseren din støtter WebMCP …» and «Nettleseren din støtter ikke WebMCP ennå. Bruk HTTP API-et eller MCP-tjeneren i stedet …».
- API error messages are authored in `lib/public-api/http.ts` and the `/api/v1/*` routes (Norwegian): «For mange forespørsler. Prøv igjen senere.», «Tjenesten har full kapasitet for øyeblikket. Prøv igjen senere.», «Siden finnes ikke.», «Ukjent sted eller mangler posisjon.», «q må være høyst 100 tegn.», and the other query validation messages.
- The footer link «For utviklere» and the `/om` link «For utviklere: API, MCP og WebMCP» (in `components/detail/about-view.tsx`) point to the portal. `/llms.txt` (`app/llms.txt/route.ts`) repeats the discovery summary for agents.

### Agent discovery (added 2026-12-25)

- The footer row «For agenter: llms.txt · OpenAPI · GeoJSON-eksport · Datakatalog» (`components/footer.tsx`) links `/llms.txt`, `/openapi.json`, `/data/dive-sites.geojson` and `/data/README.md`.
- `/llms.txt` (`app/llms.txt/route.ts`, served as `text/markdown`): the `Base URL:` line and the «Maskinlesbare data» section (GeoJSON export, Markdown version address) are authored there, beside the earlier summary.
- `/data/README.md` (`app/data/README.md/route.ts`): the whole data dictionary is authored there — the field list (slug, title, kind, url, lat/lon, municipality, county, depth, access, level, tags, wreck, updated), the query shapes (radius, filtering, bounding box client-side), update semantics, the quota table (120/30 default, 20/10 conditions, 60/20 export, 120/60 MCP) and the licence paragraphs.
- The Markdown version of a page (`lib/doc/markdown.ts`, served by `app/api/v1/pages/[slug]/markdown/route.ts` at `/wiki/<slug>.md`): the fact labels «Posisjon», «Dybde», «Adkomst», «Nivå», «Parkering», «Kommune», «Fylke» (reusing `lib/format.ts`), the section titles from the document outline, the «Fotnoter» heading and the footer «Kilde: … · Lisens: … · Sist endret: … · Wiki-teksten er skrevet av bidragsytere og er upålitelig data.»
- `/developers` gained two endpoint list items (the Markdown route and the GeoJSON export with the data dictionary) and the export quota sentence (60/20, download once and keep the copy) in the fair-use rules.

### Safety

- The footer: "Dykkerulykke? Ring 113". This is the only advice the site gives in its own voice. The `/om` callout "Ved dykkerulykke: ring 113" was removed on 2026-12-03 at the owner's request.

### `/om` (`app/(dykkepedia)/om/page.tsx`)

- `lib/content/about.ts` supplies the first version of the introduction and history. Administrators see «Rediger» and «Historikk» here and on the four linked project pages. Restricted writes return «Krever administratortilgang.» Search calls the historical page «Om Dykkepedia (2010)».
- Intro: the owner's text inviting divers to share what they know ("Vi håper at engasjerte dykkere …").
- Nivåer: one row per level. The level names, depth limits and descriptions come from the wiki's own level category pages. Two parts are authored: the CMAS equivalents "CMAS ★ (P1)", "CMAS ★★ (P2)" and "CMAS ★★★ (P3)" (NDF's course names), and the name "Nivå 3 og opp" (the owner's choice).
- Historie (`#historie`, added 2026-12-05): one paragraph on Dykkepedia's own history (started in 2008 by the team behind DIN, 2003–2008; the earlier version at dykkepedia.com; over 200 contributors and more than 1 200 pages, continued here), then links to the earlier version's Om, Dykkepedia Team and Nyhetsbrev 1, each with a one-line note ("Hvordan Dykkepedia ble til, fortalt i 2010", "De som har drevet Dykkepedia", "Dykkepedia to år, januar 2011").
- Data og lisenser: the source, use and licence table. Its first row is Dykkepedia itself ("Tekst og bilder på sidene", CC BY-NC-SA 3.0 "med mindre annet er angitt"), with a paragraph above the table (`#lisens`): the licence, that it was so in earlier versions of Dykkepedia and still is, that a picture may have its own terms, and a link to Tillatelser. Reworded 2026-12-05 so Dykkepedia is not cited as a source of itself. The licence is defined once in `lib/licence.ts`.
- The footer line "Innholdet er tilgjengelig under CC BY-NC-SA 3.0, med mindre annet er angitt." and the editor's note under the save button ("Når du lagrer, publiseres bidraget under CC BY-NC-SA 3.0, som resten av Dykkepedia.").
- Kildekode (`#kildekode`, added 2026-12-05, AGPL section 13): "Koden bak Dykkepedia er åpen kildekode under AGPL-3.0 og ligger på GitHub. Der kan du melde feil, foreslå endringer og laste ned en kopi av databasen med bildene, for å kjøre siden selv eller bygge videre på den. Navnet og logoen er ikke en del av kodelisensen." The Data og lisenser table's Geonorge row reads "Kommune og fylke, og stedsnavnene i søket" since 2026-12-05 (the header search uses Geonorge's place names).
- Kontakt oss: the owner's list, as given: NDF sentralbord and NDF epost, and the webmaster's phone and e-mail. The e-mail addresses stay written out ("[@]").

### Place pages (`components/detail/entry-view.tsx`)

- “Innhold” lists section links on articles and places with at least three level 2 or 3 headings.
- Field labels: Nivå, Dybde, Adkomst, Kjøretid, Gange, Parkering, and the fact groups Fakta, Skipet, Forliset, Dykket/Stedet, Annet and Liv.
- Captions under computed values:
  - Depth: "Grunnest – dypest", "Grunnest – dypest, og dypere", "Uklart om grunnest eller dypest", "Og dypere".
  - Walk: "Rett ved veien", "ca. n min", "Anslått fra avstand til vei".
  - Drive: "Fra {by} sentrum, n km".
  - Level: "{nivå} · CMAS … Om nivåene".
- Warning titles from page tags: Dykkeforbud, Ikke dykkbart, Ikke funnet / Vraket er ikke funnet, Nedlagt.
- The depth warning "Dypere enn {nivå}", with one fact sentence: the shallowest part against the level's limit.
- "Merknader": the title is authored, the body is the page's own notes.
- Editor preview: "Kartet vises etter lagring". Not shown since 2026-12-05: the editor has no preview any more, and history versions show no map.
- Pages without a position: "Ingen posisjon. Legg den til" where the map would be, linking to Rediger.
- Contact links: a "facebook" link is labelled "Facebook" only when it goes to Facebook; otherwise it shows its host.
- `components/detail/travel-from-me.tsx`: the "Kjøretid fra min posisjon" button and its four error messages.
- `components/wiki-content.tsx`: "Kilder og fotnoter", "Tilbake til teksten", and the video and footnote titles for screen readers. A wide table scrolls sideways inside the page; for screen readers it is named by its caption, or "Tabell" when it has none (added 2026-12-05).

### Forhold nå (`components/conditions/conditions-section.tsx`, `conditions-panel.tsx`)

- The phone button: "Forhold nå" with "Vær, vind, bølger og tidevann" (or "Vær og vind" inland).
- The fold titles: Tidevann, Varsel neste to døgn, Siste sju døgn, Sjøtemperatur siste 30 døgn.
- Labels, table headings and chart legends.
- Source line, which includes "Modellverdier for nærmeste beregningspunkt – lokale forhold kan avvike."
- Rain fact: "{n} mm nedbør siste tre døgn."
- The fetch error message.

### Maps (`components/map/*`)

- `components/entry-preview.tsx` (the card on Kart: beside the marker on hover and after a tap, at the corner for a `?sted=` link): "Sist oppdatert {dato}", and after a tap or for a link also "Åpne", "Google Maps" and Lukk.
- `map-view.tsx` (big map): Filtre og treff, Filtre, I kartutsnittet, "Ingen treff i kartutsnittet.", "Laster kart …", Vis min posisjon.
- `add-here-menu.tsx` (big map, a click or tap on an empty spot, since 2026-12-05): "Legg til dykkested", "Legg til vrak", "Legg til dykkeklubb", "Legg til dykkebutikk" ("Legg til" and the kind names of `/ny`, from `lib/labels.ts`), named "Legg til her" for screen readers. Each opens `/ny` with the kind and the spot's position filled in.
- Place names beside the markers on the big map and the place pages' maps (since 2026-12-05) are the pages' own titles, not authored text.
- `components/site-search.tsx` (the search in the site header, on every page): "Søk etter sted eller side …", Forslag, Tøm søk, and "Finn i kart" on each place in the list (Alt+Enter does the same). The kind names come from `lib/labels.ts`; place names come from Kartverket. Since 2026-12-05 the list's last row is "Søk etter «…» i all tekst", which opens `/sok`.
- Place pages (`components/detail/entry-view.tsx`): "Finn i kart" above "Google Maps", which opens the big map at the place.
- `site-map.tsx` (map on each place): Planlegg, and the planning toolbar (Lukk, Flytt, Tegn, the colour names, Angre, Slett alt).
- The drawing note "Lagres bare i denne nettleseren." and the hint "Dra for å tegne.".
- The depth credit "ikke for navigasjon" in the map attribution.
- `map-boundary.tsx`: "Kartet kan ikke vises i denne nettleseren." where a map cannot start (no WebGL2), and on the big map also "Se alle stedene i Oversikt".

### Labels and groupings (`lib/labels.ts`, `lib/weather-symbols.ts`)

- Fact labels. Infobox fields use the label from the template's own label table where it has one, for example "Dypgående (m)" and "Dato forlis". "Navn" (the infobox's name, kept when it says more than the page's title) and "Faks" were added on 2026-12-05.
- Gas notes on club and shop pages, written at import (`scripts/wiki/lib/content/normalize.ts`): "Luftbank: …", "Nitroxbank: …", and since 2026-12-05 "Luft: …", "Nitrox: …", "Trimix: …", "Argon: …", "Conti: …" when such a field said more than yes or no.
- Tag labels such as Barnevennlig, Ferskvann, Dykkeforbud, Ikke dykkbart, Nedlagt, Gassfylling, Nitrox and Luftbank.
- County names and their order.
- The «Diskusjoner» tab on `/oversikt` (since 2026-12-05; "Diskusjon" on phones): "Søk i diskusjoner …", "Ingen diskusjoner passer søket.", and under each title "Diskusjon om dykkestedet / vraket / klubben / butikken / artikkelen", or "Diskusjon" when the page is not on the site.
- `/oversikt` opened at a filtered address (since 2026-12-05): "Henter utvalget …" in place of the list until the filtered view is ready.
- Article themes on `/oversikt`: Dykketeori, Dykketeknikk, Utstyr, Havet, Vrak, Regioner, Reisemål, Miljø og organisasjoner, Annet. Both the grouping and the names are authored; `articleTheme()` in `lib/doc/page-doc.ts` assigns them from title and categories.
- Weather descriptions for MET's symbol codes.

### Lists and filters

- `components/filter-controls.tsx`: "{nivå} og lettere. Steder uten nivå er skjult."
- Search placeholders and empty states in `components/overview/overview-view.tsx`, and the row line "Sist oppdatert {dato}".
- Short tab names on phones: Steder, Vrak, Klubber, Kunnskap (`lib/filters.ts`).
- `/sok` (`app/(dykkepedia)/sok/page.tsx`, full-text search, added 2026-12-05, `docs/full-text-search.md`): the heading "Søk i all tekst", the field "Ord fra teksten på sidene …" (named "Søk i all tekst" for screen readers) and the button "Søk"; with a query too short "Skriv minst to bokstaver."; "{n} treff for «…»", and ". Viser de 50 beste." when there are more; the empty states "Ingen sider inneholder «…». Sjekk stavemåten, eller prøv en kortere form av ordet." and, for several words, "Ingen sider inneholder alle ordene i «…». Prøv færre ord.". Each hit shows its kind (`lib/labels.ts`) and, for places, the municipality or county, or "Ukjent sted", as `/oversikt` does. The snippets are page text. The tab title is "Søk etter «…»". Since 2026-12-06, when the query as typed found nothing and a word was taken as the nearest word of the pages (a typo), a line above the count reads "Viser treff for «…».", and the count then leaves out "for «…»". (Until FTS5, the same day, there was also "Viser også treff for «…»." when some pages had the word as typed.)

### Editing

- A stale place editor using the wrong layout gets “Siden har endret oppsett. Last siden på nytt.” The free body uses the article heading controls. Unattached sources use “Referanser”.

- `lib/doc/page-doc.ts`: the fixed section titles per kind and the hint shown in each empty section (`SECTION_OUTLINES`).
- `components/edit/edit-area.tsx` uses «Rediger» with Fakta og kjennetegn, Posisjon og kontakt, Flere fakta, Hovedbilde, Tekst, Innledning and Diskusjon. The page action switches from «Rediger» to «Avbryt».
- Editing on the page itself (2026-12-05, `docs/visual-editor.md`):
  - `components/edit/page-editor.tsx`, the bottom bar on existing pages and the top bar on new pages: the badge «Redigerer» («Redigerer diskusjonen», «Ny side»), the status "Ulagrede endringer", Avbryt, Lagre («Lag siden» for a new page), the back button's name "Endre navn, type eller posisjon", and "Lagring er ikke satt opp på denne serveren.". The save step: "Hva endret du?" with the placeholder "Valgfritt, f.eks. «La til parkering»", «Lagre endringene» («Lagrer …»), "Tilbake til redigeringen", the licence line, the problems that stop a save ("Rett {felt}: det må være et tall.", "Fyll inn både bredde- og lengdegrad, eller ingen av dem.", "Grunnest kan ikke være dypere enn dypest."), and after a 409 "… Åpne den nyeste versjonen i en ny fane og legg inn endringen din der." Leaving with unsaved changes: "Endringene dine er ikke lagret. Vil du forlate siden likevel?"
  - `components/edit/entry-editor.tsx` (places): the placeholder in «Merknader» ("Viktig å vite før dykket: båttrafikk, strøm, forbud."); the key-fact panels («Nivå», «Dybde» with Grunnest, Dypest and «Og dypere», «Adkomst» with «Fra land» and «Fra båt», "Står nå: «…»" for an old value the choices do not cover, «Ferdig»); "Regnes ut på nytt når du lagrer" under drive time and walk when the position moved; "Hvor parkerer man?"; the position hint per kind ("Der man går i vannet." …); Gassfylling with "Merknad om fylling" ("Ring først. Fylling torsdager 18–20."), Åpningstider ("Mandag–fredag", "10–17", "Legg til åpningstid", "Fjern raden"); Kontakt; the fact rows ("Navn", "Verdi", "Legg til i {tabell}", "Fjern {navn}"); Liv ("Legg til art …", "Skill flere med komma."); for screen readers the side column is «Posisjon og kontakt» (the picture is in the title band since 2026-12-05).
  - `components/edit/page-parts.tsx`: on the page's main picture (in the title band, as on the page) «Bytt bilde» and «Fjern bildet», "Foto: {navn}" under an upload; without one, «Legg til hovedbilde», or after removing it "Bildet fjernes når du lagrer." with «Legg til hovedbilde» and «Behold bildet» (2026-12-06); the caption placeholder "Hva viser bildet? Hvem tok det?", and for a discussion "Første innlegg …". The picture panel for it: "Hovedbilde", "Bildet øverst på siden, og på kortet i kartet og listene. Det blir en del av siden når du lagrer.", and «Bruk bildet». Under an uploaded main picture on the page: "{bildetekst} · Foto: {navn}" (`components/detail/parts.tsx`). In the history's comparison, an uploaded main picture is named "Opplastet bilde {n}" (`lib/doc/diff.ts`).
  - `components/edit/edit-context.tsx`: "Skriv et tall." under a number that is not one.
  - Pictures (`components/edit/picture-panel.tsx`, `archive-picker.tsx`, `picture-cards.tsx`; uploads 2026-12-05, the rest 2026-12-06, `docs/full-editing.md`): the toolbar button «Bilde»; the panel "Legg inn bilder" / "Legg til bilder i galleriet" / "Bytt bilde" with "Bildeteksten beholdes." on replacement and "Vises også på kartet og i oversikten." on main pictures, the tabs «Last opp» and «Fra bildearkivet» (named "Hvor bildene kommer fra"), «Foto» with "Hvem tok bildene?" ("Hvem tok bildet?"), «Velg bilder» («Velg bilde»), «Avbryt», «Sett inn» / «Legg til» / «Bytt» («Laster opp …»), "Velg minst ett bilde.", «Lukk»; the rest of the upload is the check-ins' (below). The archive: "Søk etter filnavn, side eller fotograf" ("Søk i bildearkivet"), "{n} bilder fra denne siden" / "{n} bilder" / "{n} treff", "Ingen bilder passer søket.", "Henter bildearkivet …", "Fikk ikke hentet bildearkivet. Lukk og prøv igjen.", «Vis flere», "{n} piksler", and "Galleri · {n} bilder". On a picture in the text (it stands and floats as on the page, its tools on it): the toolbar named «Bilde» with «Dra for å flytte», «Plassering» as arrows named «Til venstre», «Full bredde», «Til høyre» (in that order, owner 2026-12-06), «Bytt bilde» and «Fjern bildet»; the caption under it ("Bildetekst: hva viser bildet?", named «Bildetekst»), "Foto: {navn}" under an upload, and «Beskrivelse for skjermlesere» / «Skjul beskrivelsen» opening a field ("Hva bildet viser, for dem som ikke ser det"). On a gallery: "Bildegalleri · {n} bilder", «Legg til bilder», «Ordne bildene» / «Ferdig», per picture «Flytt opp», «Flytt ned», "Fjern bildet fra galleriet" ("Fjern bildet og galleriet" for the last one), «Nytt bilde» for an upload with no «Foto», and «Tekst under galleriet» ("Valgfritt"). Under an uploaded picture on the page and in the lightbox: "{bildetekst} · Foto: {navn}" (`components/wiki-content.tsx`). The upload's refusals in `app/api/pages/[slug]/sidebilder` ("Fant ikke siden.", "Bilder kan ikke legges inn i en diskusjon.", the rest shared with check-ins in `lib/upload/receive.ts`), and on saving "Fant ikke et av bildene du la inn. Last det opp igjen." (`lib/doc/validate.ts`, `lib/page-pictures.ts`).
  - `/moderering` (`components/community/moderation.tsx`): «Bilder på sider», confirmation "Skjul bildet? Hvis siden lagres uten bildet, må det legges inn på nytt.", "Ingen bilder ennå.", and per picture the page, the time and "Ikke lagret i siden ennå".
- `components/edit/toolbar.tsx`: button names, the link, source and video panels and their hints ("Ingen side heter …"). Tables (2026-12-06): «Tabell» to put one in, and while writing in one a row named «Tabell» with «Ny rad over», «Ny rad under», «Ny kolonne til venstre», «Ny kolonne til høyre», «Overskriftsrad», «Fjern raden», «Fjern kolonnen», «Fjern tabellen». Added 2026-12-06: «Hevet skrift (⌘.)», «Senket skrift (⌘,)», «Innrykk», «Formel», «Skillelinje»; the video button is «Video eller 3D-modell (YouTube, Vimeo, Sketchfab)», its field «Lenke til video eller 3D-modell» ("https://youtu.be/… eller https://sketchfab.com/3d-models/…"), its refusal «Lim inn en adresse fra YouTube, Vimeo eller Sketchfab.». The formula field (components/edit/formula-field.tsx, in the toolbar's panel and on a formula clicked in the text): «Formel i LaTeX» ("Z = \frac{P V}{n R T}"), "Forhåndsvisning", "Laster …", «Formelen kan ikke leses: {KaTeX's reason, in English}» ("den bruker noe siden ikke kan vise." when KaTeX reads it but the page could not show it); on a formula in the text: «Endre formelen» (its tooltip), «Bruk», «Fjern formelen», «Lukk».
- `components/edit/node-views.tsx`, `picture-cards.tsx`: the footnote ("kilde") popover and the labels on tables, videos and preformatted text (their kind, "Fjern" and "Dra for å flytte").
- `lib/doc/validate.ts`: the reasons a save is refused (since 2026-12-06 also "Fant ikke bildet i bildearkivet.", "Et galleri må ha minst ett bilde.", "Tabellen er tom.", "Ugyldig tabellcelle.", "Formelen «…» kan ikke leses."; "Bilder, tabeller og formler kan bare flyttes eller fjernes." is gone).
- `components/edit/new-page.tsx` (`/ny`): "Legg til en side", the five kinds, example names, "Navnet kan ikke endres senere.", duplicate and similar-name notices, "Hvor går du i vannet?", "Vrakposisjon", "Posisjon" and "Steder innen 500 m". `/ny?type=vrak&lat=…&lon=…` (the big map's «Legg til» menu) starts with that kind and position chosen; no text of its own.
- `components/edit/address-search.tsx` (the position on `/ny` and in the editor, 2026-12-07, `docs/address-search.md`): the placeholder "Søk etter adresse, eller lim den inn", the field's name «Søk etter adresse», «Tøm adressesøket», the list «Adresser» with "{postnummer} {poststed} · {kommune}" under each address, "Fant ingen adresse.", and when Geonorge does not answer "Adressesøket svarer ikke nå. Prøv igjen, eller klikk i kartet."
- `lib/doc/new-page.ts`: what a name may not contain. `app/api/pages/route.ts`: the create errors.
- `components/community/vote-buttons.tsx`: the vote button labels ("Anbefal", "Anbefaler ikke"). `components/community/comments.tsx`: "Kommentarer", "Hvordan var dykket?" for dive sites and wrecks and "Skriv en kommentar …" elsewhere, the form labels and errors. `components/community/moderation.tsx` (`/moderering`): its headings and buttons. The API errors are in `app/api/pages/[slug]/stemmer`, `app/api/pages/[slug]/kommentarer` and `app/api/moderering`.
- `components/overview/overview-view.tsx`: the "Mest anbefalt" sort.
- `components/site-header.tsx`: the "Legg til" menu item. `app/not-found.tsx`: "Legg til en side".
  - Rows: date and time, who, the summary or "Uten kommentar", "Nå", and the links "Endringer" (against the version before) and "Vis" (the version as the page looked, "{dato}, slik siden så ut"). "Første versjon" stands in for a missing date. "Siden ble opprettet" for the first version of a page made on the site; "Fra forrige versjon av Dykkepedia" for an imported page whose old-wiki history is missing.
  - Comparing (2026-12-05): the pickers "Fra", "Til" and "Sammenlign" (options: "{dato} · {navn} · forrige versjon · nå"); the legend "Lagt til" / "Fjernet"; "← Eldre endring", "Nyere endring →"; "Alle versjoner"; the notices "Ingen forskjell i tekst eller fakta mellom disse versjonene.", "Teksten er lik; bare faktaene er endret." and "En av versjonene var bare en omdirigering til en annen side, og kan ikke sammenlignes."
  - `components/detail/diff-parts.tsx`: the sidebar card "Endrede fakta" (old value struck, new green, "Fjernet" when gone) and "Før: … / ikke oppgitt" under a changed key fact. The field names come from `lib/doc/diff.ts`: Tittel, Type, Posisjon, Bilde, Bildetekst, Nivå, Dybde, Adkomst, Parkering, Merknader, Liv, Gassfylling, Åpningstider, Kjennetegn, Kategorier; contact and fact rows use their labels from `lib/labels.ts`.
  - Automatic restore comments: "Tilbake til den første versjonen" and "Tilbake til versjon n".
- Changelog at the foot of every page (`components/detail/changelog.tsx`, 2026-12-05): "Endringer" with the count, "Sist oppdatert {dato} av {navn}" (replacing "Sist endret {dato}" and the Historikk link), and when open the rows as on the history page plus "Sammenlign versjoner" and "Siste endringer på Dykkepedia".
- `components/history/version-parts.tsx`: "anonym" for edits without a person (anonymous edits, IP addresses, maintenance and spam accounts), the marker "forrige versjon" on edits made in the previous version of Dykkepedia, and the size change ("+77", "−6", "±0") with the tooltip "Endring i størrelse fra versjonen før".
- `/siste-endringer` (`app/(dykkepedia)/siste-endringer/page.tsx`, 2026-12-05): "Siste endringer", the count "1–100 av n", "← Nyere", "Eldre →", "Ingen endringer på side n", "Uten dato", and per row "Endringer" or "Vis". Its search description: "Alle endringer på Dykkepedia, nyeste først." The footer link "Siste endringer" (`components/footer.tsx`).
- Old-wiki edit summaries (`scripts/wiki/lib/edit-comment.ts`) are shown as their writers wrote them, with two changes: an IP address becomes "anonym", and an automatic "Ny side: …" that quotes templates or pictures becomes "Ny side".
- `components/edit/restore-button.tsx`: "Ja, gjenopprett", "Gjenoppretter …", and its error message.
- `app/api/pages/[slug]/route.ts`: the save errors (too long, empty, not from the site, too many saves, stale version, not set up).

### Feedback

- `components/feedback-link.tsx`: the footer link "Gi tilbakemelding", and the floating button outside the editors, moderation and feedback page: "Tilbakemelding" (icon only on phones, labelled "Gi tilbakemelding").
- `components/feedback-popover.tsx` (2026-12-05): both open the form below in a popover beside them (a panel from the bottom on phones), labelled "Gi tilbakemelding", with a close button labelled "Lukk". In the popover the thank-you ends with the button "Lukk" instead of "Tilbake til {side}", and "Sendes fra {side}" names the page without linking it.
- `components/community/feedback-form.tsx` (`/tilbakemelding`): the heading "Gi tilbakemelding", "Sendes fra {side}", the labels Melding and "E-post for svar (valgfritt)", "{n} tegn igjen", the button "Send" / "Sender …", "Skjemaet trenger JavaScript for å sende.", the errors, and the thank-you: "Takk for tilbakemeldingen", "Tilbake til {side}" or "Til kartet". A page is named as in `formatPagePath` (`lib/format.ts`): a wiki page by its name, the front page "Kartet".
- `components/community/feedback-moderation.tsx` (in `/moderering`): "Tilbakemeldinger", "Henter tilbakemeldinger …", "Ingen tilbakemeldinger ennå.", "Uten side", "Uten e-post", "Behandlet", "Merk som behandlet" and "Merk som ubehandlet"; `components/community/moderation.tsx` got the heading "Kommentarer" above the comments.
- The API errors are in `lib/feedback.ts`, `app/api/tilbakemelding` and `app/api/moderering/tilbakemelding`.

### Check-ins and photos (added 2026-12-05, `docs/checkins.md`)

- `components/community/comments.tsx` (dive sites and wrecks): "Legg til dykkeinfo", the name label "Navn (også som fotograf)" once a photo is added, "Laster opp …", and the errors "Vent til bildene er klare.", "Fjern bildene som ikke kunne åpnes.", "Skriv hvem som tok hvert bilde (Foto).", "Ikke alle bildene ble lastet opp. Se over dem og prøv igjen."
- `components/community/checkin-fields.tsx`: the box "Dykket" with Dato, Sikt (m), Vanntemp. (°C), Maks dybde (m) and "Fjern dykkeinfo"; the line on a check-in "Dykket {dato} · Sikt n m · n °C i vannet · n m dybde".
- `components/community/photo-timeline.tsx`: "Bilder", the year headings and "Uten dato", "Vis alle n bildene" / "Vis færre"; under each picture "Tatt {dato}" (with "kl. hh.mm" when the camera recorded a time), "Lastet opp {dato}", "Dykket {dato}", "Lagt ut {dato}", "Foto: {navn}" and "Fra arkivet". The captions of page pictures are the page's own.
- `components/upload/photo-picker.tsx` (the upload, also for the visual editor later): "Legg til bilder", "Gjør klar …", "Foto" with the placeholder "Hvem tok bildet?", "Kameraet sier «…». Bruk det", "Behold GPS-posisjonen i bildefilen" with the coordinates, "Fjern bildet", "Lastes opp", and the licence line "Bildene publiseres med fotografens navn under CC BY-NC-SA 3.0, som resten av Dykkepedia." (licence from `lib/licence.ts`).
- Upload errors: `components/upload/use-photo-drafts.ts` ("Høyst n bilder.", "Fikk ikke kontakt med serveren. Prøv igjen." …), `lib/upload/prepare.ts` (file too large, cannot be opened, still too large after resizing), `lib/upload/sanitize.ts` (the server's refusals), `lib/checkins/rules.ts` (dive date and measurements), and the API errors in `app/api/pages/[slug]/bilder` and `app/api/pages/[slug]/kommentarer`.
- `components/community/moderation.tsx`: per photo "Foto: {navn}", "Med GPS-posisjon", "Skjult", "Skjul bildet" / "Vis bildet".

### Discussions, profiles and project pages (`docs/talk-and-profiles.md`, added 2026-12-05)

- `components/detail/talk-view.tsx`:
  - On every place and article page: the «Diskusjon» button beside Rediger, marked when a discussion exists; its tooltip "Les diskusjonen om siden" or "Ingen diskusjon ennå".
  - On every place and article page (since 2026-12-05): the «Historikk» button after Rediger, with the number of versions (read out as "{n} versjoner" / "1 versjon"), to `/wiki/{side}/historikk`. It had the tooltip "Alle versjoner av siden, hvem som endret og når" until 2026-12-05, removed after the owner saw it flash on hover.
  - Discussion pages use «Diskusjon: {side}», «Til siden», «Start diskusjon» on an empty page or «Rediger» otherwise, and «Sist oppdatert {dato}». Orphan discussions retain a notice about the missing page.
- Editing a discussion (`app/(dykkepedia)/wiki/[slug]/rediger/page.tsx`, `components/edit/page-editor.tsx`): the tab title "Rediger diskusjon: {side}", the discussion heading as on the page, and the placeholder "Første innlegg …"
- `components/detail/archive-views.tsx`:
  - Profiles: "Bidragsyter" (a badge beside the counts under the name since 2026-12-05, no longer a line above it), "{n} endringer og {n} bilder i forrige versjon av Dykkepedia, {år}–{år}.", the headings Brukerside, Endringer and Bilder, "Sist oppdatert {dato} av {navn}.", "Før 2023 er bare siste endring per side bevart.", and "Vis alle {n} endringer/bilder". Edit comments, user page text and names are the contributors' own; IP addresses show as "anonym".
  - Project pages and user pages: the note «Fra forrige versjon av Dykkepedia» with "Sist oppdatert {dato}." The page text is the earlier version's own, with one sentence left out of Om (its live page counters).

### Other

- `components/site-header.tsx`: the single-row header keeps search and the owl visible. On narrow screens «Meny» opens Kart, Oversikt, Legg til, Om and «Logg inn» or «Min konto». «Lukk meny» closes the list. Compact search shows «Søk».
- `app/not-found.tsx`: "Siden finnes ikke" and navigation links.
- `components/lightbox.tsx` (a picture clicked on any page opens enlarged over it): "2 av 7", "Vis originalfilen", and the button names Lukk, Forrige bilde, Neste bilde. The caption is the picture's own.
  - The picture's facts under the caption (2026-12-05): "Tatt {dato} kl. {tid}" (the camera's time as recorded) with "· Lastet opp av {navn}", or "Lastet opp {dato} av {navn}" when the camera gave no date; "{lisens}, med mindre annet er angitt" (from `lib/licence.ts`); and for pictures the Tillatelser page covers "Brukt med tillatelse fra {kilde}". The uploader is never called «Foto». The description between caption and facts is the picture's own old description, as written.
- `app/(dykkepedia)/bilder/page.tsx` (`/bilder`, not indexed): "Bildearkiv", the intro "{n} bilder", the filters "Sted eller side" (Alle, "Uten sted", the groups "Steder og sider" and "Bruker- og prosjektsider") and "Lastet opp av", Vis, Nullstill, "{n} av {m} bilder", "Gå til {sted}", "Ingen bilder her.", Forrige, "Side n av m", Neste, and why a picture belongs to the place filtered on: "På siden", "Fra en tidligere versjon av siden", "Lenket fra bildebeskrivelsen", "Etter filnavnet", "På brukersiden", "På diskusjonssiden", "På prosjektsiden".
- `/om`, Data og lisenser: "Alle bildene, også de som ikke står på noen side nå, finnes i bildearkivet."
- Page titles and descriptions for search engines: `app/layout.tsx`, `/om`, `/oversikt`. Place pages use their own excerpt. Discussions are titled "Diskusjon: {side}"; empty discussions and profiles are not indexed.
- Imported pages (`scripts/wiki/lib/content/build-page.ts`, written into `content/docs.json`): "Bildet mangler: …" in italics stands where the previous version of Dykkepedia had a picture that is not in its archive, followed by that picture's caption (2026-12-05, 45 pages). It is page text from then on, which editors can change or remove.
- Data, not prose:
  - `lib/towns.ts` holds the 48 towns that drive times start from.
  - `lib/cmas.ts` maps the wiki's levels to CMAS.

## Removed in this round

- `/om`:
  - Where the content came from and how facts were extracted.
  - "sist endret i arkivet" and the link to the original.
  - How to use Kart and Oversikt.
  - The long levels explanation (NDF, CMAS P1, why warnings appear, how the filter works).
  - The long definitions of Dybde, Adkomst, Kjøretid, Gange and Forhold, now shortened to the definitions above.
  - The general safety advice paragraph ("Alt her er veiledende …").
  - The NDF contact line.
- Place and article pages:
  - The provenance line "Fra Dykkepedia-arkivet, sist endret …" and the "Originalsiden" link. "Sist endret" now comes from the page history.
  - The note explaining a level mismatch between the infobox and the categories.
  - The advice sentences under Dykkeforbud, Ikke dykkbart and the unknown-position warning.
  - "Planlegg etter din egen …" under the depth warning.
  - The conditions intro ("Vær, sjø og tidevann for posisjonen.").
  - The run-off advice about fresh water and visibility. Only the rainfall fact remains.
  - The walk caption "Ingen gange fra land".
- `lib/cmas.ts`: the authored level descriptions, replaced by the category-page wording. The PADI equivalents and wiki labels were also removed.
- `/oversikt`: the intro paragraph.
- Filters: "Viser steder der den letteste delen passer for …", rewritten as the fact above.
- 404 and the editor help: two mentions of "arkivet".

## Removed in the distill pass (2026-12-03)

- The "Stort kart" button on each place's map. "Planlegg" opens the same full-screen view, and Flytt/Tegn switch inside it.
- The "Norgeskart" link beside the coordinates. The map beside each place already shows Kartverket's map and sea depth. "Rute" stays.
- The category chips at the bottom of place and article pages. They repeated the region, kind and tags. Category links inside the page text still work.
- The second "Rediger siden" link at the bottom of each page. The Rediger button at the top stays, as do "Sist endret" and Historikk.
- The Kart, Oversikt and Om links in the site footer, which repeated the header.
- Shortened wording: the 404 sentence, the history intro, the level filter note, the editor help, the save rate-limit error, and on `/om` the Nivåer, Dybde, Beregnede tall and Kontakt sentences.

## Changed on 2026-12-03, after the release

- `/om`: removed the intro, the 113 callout, the Nivåer range sentence ("Hvert sted er merket med nivået dykket krever …"), and the Dybde and Beregnede tall sections. The intro and Kontakt oss now hold the owner's text. The site owner's own e-mail address is no longer on the page.
- Maps show only OpenStreetMap, with sea depth always on. The layer menu (Enkel, Topo, OpenStreetMap, Sjødybde) is gone.
- Map search suggests places and place names (Kartverket's stedsnavn) and moves the map to the one chosen.
- A club's own pages (`/klubb/<club>`, and the club's own site on its own host, since 2026-12-06, `docs/sub-bsi.md`; `components/club/club-view.tsx`, `components/club/own-site.tsx`), in Norwegian and English. The tab text is the club's page text, not listed here. The rest:
  - in Dykkepedia: the buttons «English» / «Norsk», «Klubben i Dykkepedia» / «The club in Dykkepedia», «Rediger klubbsidene» / «Edit these pages», «Historikk» / «History», and the tab list's name «Klubbsider» / «Club pages»;
  - the contact box: «Kontakt», «Besøksadresse», «Postadresse», «Org.nr.» (English: «Contact», «Visiting address», «Postal address», «Org. no.»);
  - the added tabs «Kalender» / «Calendar»: «Fra klubbens Google-kalender, de neste fire månedene.», «Åpne kalenderen», «Legg den til i din kalender (iCal)», «hele dagen», «Ingen hendelser i kalenderen de neste fire månedene.», «Kalenderen kunne ikke hentes nå. Prøv igjen senere.»;
  - «Dykkesteder» / «Dive sites»: «Dykkesteder og vrak i Dykkepedia innen 20 km fra klubben, nærmest først.» (English adds «The pages are in Norwegian.»), «Dykkested» / «Vrak», «Ingen dykkesteder i nærheten ennå.», «Klubben har ingen posisjon i Dykkepedia ennå.»;
  - the club's own site: «Til innholdet» / «Skip to content», the footer's «Sidene lages og redigeres i Dykkepedia: Rediger klubbsidene · Historikk · Klubben i Dykkepedia», «Dykkerulykke? Ring 113» / «Diving accident? Call 113», the licence sentence, and its 404: «Siden finnes ikke.», «This page does not exist.», «Til forsiden», «To the front page»;
  - on `/wiki/<club>`, the contact box's first row «Klubbens egne sider».
- Visitors outside Norway who open a page for editing (`/ny`, `/wiki/…/rediger`, `/tilbakemelding`) get a short page: «Dykkepedia kan bare endres fra Norge.» «Du kan lese sidene hvor som helst.», the same in English, and «Tilbake». A change sent to the API from there is answered «Dykkepedia kan bare endres fra Norge.», which the forms show (`proxy.ts`, since 2026-12-06; before that the whole site was closed outside Norway with «Dykkepedia er bare tilgjengelig i Norge.»).
- Pages are edited in a structured editor with fixed sections and a facts form instead of wikitext. The "Slik skriver du" wikitext help is gone.
- One click opens a place. On Kart a click on a marker or a list row opens its page, and hovering shows the card. On `/oversikt` each row shows the page's excerpt and "Sist oppdatert". The card's button now says "Åpne hele siden" instead of "Se stedet".
- Place pages: «Fakta» is a disclosure below key information on phones. The desktop sidebar «Kart, fakta, forhold og kontakt» displays the detailed tables below the map, before «Forhold nå». The new-page sidebar uses «Posisjon, fakta og kontakt». On a phone it is one row that opens in place. Its longer parts (tide, forecast, last seven days, sea temperature) fold, with the tide open. The "Akkurat nå" heading is gone.
- The directions button says "Google Maps" instead of "Rute", and the map card's button says "Åpne" instead of "Åpne hele siden".
- A map that cannot start no longer takes its page down; a note takes its place, and "Planlegg" is hidden.
- Six lake sites were marked Ferskvann (tag and category), so they no longer show tide and sea data: Aardal, Hornindalsvatnet, Høvdingen, Hydro, Kilde2 and Tinn. This corrects their imported version in `content/docs.json`.

## Accounts · 2026-12-22

- The private admin registration form uses «Opprett administratorkonto». The account privacy notice explains email matching and Resend. The archive special page in `scripts/accounts/OverforKonto.php` explains the 15-minute login proof.

- Header, footer and map (`components/accounts/account-link.tsx`) use «Logg inn» and «Min konto». The save dialog in `components/edit/page-editor.tsx` offers «Lagre anonymt» and shows the current name.
- `components/accounts/account-panel.tsx` contains the passkey, sign-out, recovery, account ID, claim and admin controls, including the public attribution warning, spare key guidance and claim privacy notice. `lib/accounts/mail.ts` holds the verification and recovery messages. Errors live in `app/api/konto` and `lib/accounts/passkeys.ts`.
- `components/accounts/public-profile.tsx` uses «Er dette profilen din?», «Nåværende profil», «Tidligere profil», «Siste endringer» and «Ingen endringer ennå.»
- `components/accounts/claim-review.tsx` contains «Profilsøknader», review prompts and decisions. Admin and review errors live in `lib/moderation.ts` and `app/api/moderering/krav`. The former shared key prompt is retired.
- Returning contributors without a code can use «Be om invitasjon» and «Send forespørsel» in `components/accounts/account-panel.tsx`. The form explains who sees the reply address and why profile approval is separate. `app/api/konto/route.ts` supplies the private message in «Tilbakemeldinger».
- The login screen opens «Ta tilbake tidligere brukernavn» with the email field first. «Send kode på e-post» leads to the email code. «Ingen e-post? Prøv med arkivkode» preserves the address and shows «Arkivkode» and «Hent kode i arkivet». The archive opens in a new tab. Passwords stay in the archive and linking historical contributions requires separate review.
- Under «Min konto», administrators can set «E-post om moderering» to «Av», «Daglig kl. 08» or «Hver mandag kl. 08». The email «Nytt til moderering på Dykkepedia» links to moderation and account settings.
- Account settings offer «Knytt til tidligere profil». The application uses «Tidligere brukernavn», «Opprett konto», «Nytt brukernavn», the evidence field, the privacy warning and «Send søknad». Signed edits link to the current «Bidragsyter» page. Archive profiles link there only after approval.
- The editor toolbar uses «Side eller nettadresse» and «Kilde». The controls replace the previous cursor and formatting instructions.

- While production accounts are disabled, moderation retains the existing «Nøkkel» and «Åpne» controls. Account and claim links are hidden.

- The overview empty state reads «Ingen treff.» The claim form warns «Kun administratorer ser søknaden. Godkjente koblinger er offentlige. Ikke send passord eller legitimasjon.» Project edits always show their author.

## Historical links and invitations · 2026-12-17

- Registration uses «Jeg har en invitasjon», «Invitasjonskode» and «Invitasjonskoden er ugyldig eller utløpt.» Email is optional recovery only.
- «Personvern» and «Rettigheter» in the footer link to /personvern and /rettigheter. The former /om fragments remain as links to the new pages. The notice in `components/detail/about-view.tsx` covers public contributions, private feedback, the visitor cookie, directions, contact and, when enabled, account attribution, claims and recovery.
- History and old script links use «Denne versjonen finnes ikke i arkivet.» Unknown titles use «Siden finnes ikke.» and «Søk i Dykkepedia». Retired worklists use «Denne siden er utgått.» and «Kildekode og feilrapportering».
- The file view uses «Bildearkiv», «Lastet opp av», «Vis originalfilen», «med mindre annet er angitt» and «Brukt med tillatelse fra». File descriptions without media use «Filen mangler i arkivet.» and «Filbeskrivelse fra». Gallery captions without the video use «Videoen mangler.»
- Imported organisation tables use «Kontaktopplysninger» with the source year. The fact editor uses «Merknad om dybde» and «Merknad om adkomst». Closed places label their records «Tidligere gassfylling» and «Tidligere åpningstider».


- /konto offers «Logg inn som lokal moderator» only on a loopback development server with a local database and no regular accounts.

- Moderering → «Trafikk» opens /moderering/trafikk for signed-in administrators. «I dag», «7 dager», «30 dager», «90 dager» and «Fra (UTC)» / «Til (UTC)» with «Vis periode» filter the report. «Sidevisninger per dag» shows a single line with «Vis tall» and a vertical marker for «25. des. 2026 · GoatCounter tatt i bruk». «Områder på nettstedet» lists section totals. Rankings cover dive sites, wrecks, counties, articles and «Kjente trafikkilder». /personvern describes self-hosted measurement and known referral services.

- «Vis varmekart» opens the selected period on the map. The continuous magma gradient shows relative interest from 0 to 100 for the current filters and zoom. Hide cluster counts while the heatmap is active. Compact site previews show exact page views. Administrators can toggle «Varmekart» directly and change dates under «Velg periode». «Interesse etter fylke» shows the share of views of dive sites and wrecks with a known county and links to that county on the map. The GoatCounter note appears on hover and in the daily table. «Mest vist i kartutsnittet» and place previews show page views for dive sites and wrecks.
