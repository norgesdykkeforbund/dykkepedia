# Lose nothing from the old wiki

## Goal

Every word the authors wrote on the previous version of Dykkepedia is in `content/docs.json` (owner, 2026-12-05). Where the converter (`scripts/wiki/`) dropped real content, fix the cause in the converter and import the affected pages again; list single cases for a person to fix by hand.

## Tools

- `bun scripts/wiki/coverage.ts` compares, per main page, the readable text of its newest old-wiki wikitext with the text of its document. Markup is stripped; template values the old infobox showed, captions, footnotes and headings count. A word counts as kept when the three-word run around it appears on the page. `--shown` counts only what the place and article views show; `--page Slug` lists one page's gaps; `--json out.json` writes them all; `DOCS=path` measures another `docs.json`.
- `bun scripts/wiki/reconvert.ts` converts every page again from the archive database (each page at its newest old-wiki text, as `sync.ts` does), makes the hand fixes again (the six lake sites), and lists the pages whose document would change. `--apply` writes just those into `content/docs.json`; `--site-edited slugs.txt` names the changed pages that also have a site revision.

## Checks

- With the converter unchanged, `reconvert.ts` changes no page (checked 2026-12-05, before the first converter change).
- Each converter change: the changed pages are pages with the targeted loss; no word of the previous document is lost; excerpts and summaries are unchanged unless meant; `bun run content:check` passes.
- Coverage before and after (words kept, pages under 90 % and under 70 %):

| `docs.json` | Held in the document | Content only | Shown on the page | Shown, content only |
|---|---|---|---|---|
| Before (fd50ba6) | 96.2 %, 82, 42 | 96.9 %, 34, 10 | 94.9 %, 142, 58 | 95.6 %, 88, 23 |
| After (20a4c3e) | 98.9 %, 64, 32 | 99.7 %, 15, 1 | 97.6 %, 120, 46 | 98.4 %, 66, 11 |

"Content only" leaves out headings over a widget that is gone (Værvarsel over `<yr>`, Kart over `{{kart}}`), empty headings from the page skeleton (an empty «Film» or «Linker» seen on five or more pages) and placeholders («Trenger info», «Ukjent»).

## What was lost, by class (before, held in the document)

| Class | Words | Pages | Examples | Now |
|---|---|---|---|---|
| Map markers (`<googlemap>`, `display_points`) | 6,247 | 15 | Sjøfartsdirektoratets_ulykkesdatabase (2,367 words), Spring «D/S Spring», Trøndelag | Kept |
| Empty heading over a gone widget | 1,172 | 750 | «Værvarsel», «Kart» | Not content |
| Section heading replaced by the section's title | 746 | 456 | «Bilder af René B. Andersen» (18), «Historien av Skovheim» (17), «Dykkeplass B» | Kept when it says more than the section's name |
| Empty heading from the skeleton | 729 | 384 | «Film», «linker» | Not content |
| Infobox `navn` | 263 | 104 | Lyngen «D/S Lyngen», Messerschmitt_(Lyngvær) «Focke-Wulf Fw 190» | Kept when it says more than the title |
| Caption of a picture the archive lacks | 133 | 22 | Florvåg_marina «Florvåg kai av Matt Duke» | Kept |
| `=X=` heading over `==Y==` pruned as empty | in the heading class | 9 | Nitrox «Bruk», Vektsystem «Blybelte» | Kept |
| Other empty headings | 85 | 30 | Kippenes, Espevær «UFO-ringen» | One-offs below |
| Infobox contact and gas leftovers | about 120 | 40 | `fax`, «Luft: 60kr pr fylling», Facebook link texts | `fax` and gas words kept; the rest are link texts or one-offs |

The first import could not find 94 pictures in page text and 37 in infoboxes. Most are in the archive under a name written differently (see «Second round» below). What is left, 9 captions on 5 pages (Bremsund, Gisund_Dykkerklubb, Kleppesjøen, Moloen, Skaddene), belongs to pictures the old wiki does not have either: it holds exactly the 2,097 files we have. Before: of the 64 with a caption, 29 captions were gone from `docs.json`, and an infobox caption stayed under whichever picture took the missing one's place (Bolsøysundet's «Åttearmet blekksprut» under a langfingerkreps, Gulen_Dykkesenter's «Logo», Tvinnitla). After: all 64 captions are in `docs.json`.

## What the converter keeps now

- 86bd8fd. Markers of the old wiki's maps become a list under the map's heading: name, description and position. A map of only the page's own position (the site's map shows it) is left out.
- 3f7f591. A section heading that says more than the section's name stays as a subheading (`docFromDetail(…, { keepNamedHeadings: true })`, used by `migrate-to-docs.ts` only; old revisions in `lib/revisions.ts` convert as before). Pruning of empty sections goes by the number of `=`, so `=Bruk=` over `==Fordeler==` stays.
- 0625eff. A missing picture with a caption leaves «*Bildet mangler: caption*» where it stood, once per caption per page, and never above the summary paragraph. A missing infobox picture's caption does the same, and the picture shown instead keeps its own caption. A place page's top picture also carries the caption it had in the text («Foto: David Gutteridge»), since the view leaves that picture out of the text.
- 20a4c3e. `navn` (when it says more than the title) and `fax` become facts under Annet; a gas field that says more than yes or no goes into the gas notes («Luft: 200/300 bar»).

301 pages changed in `docs.json`. Helleneset, the only page with a site revision, is not among them.

Second round (2026-12-05, after the picture-facts work found 113 pictures the newest old-wiki text shows but the pages did not):

- File names are matched with composed letters and without direction marks (`mediaKey` in `scripts/wiki/lib/content/build-page.ts`; `cleanTitle` in `inline.ts`). The archive stores 96 names decomposed (`a` + ring for `å`) while page text has them composed, and a dozen infoboxes and links have an invisible U+200E after the name. The stored media path is unchanged.
- An infobox `bilde` holding picture links takes the first as the page's picture and puts the rest at the top of the text (Håkonshella).
- A second infobox goes into the text where it stood: its name in bold, its picture, its values as a list (Byvrakene's Bjarte).
- A picture link whose `]]` is on the next line is read (Ramtonveggen).

72 pages changed; 112 of the 113 pictures now show on their pages (`content/archive/files.json`: places «old-version» 116 → 4, «page» 1,918 → 2,030), and their «Bildet mangler» lines are gone. The one left, Nobel's `[[ByssaX,_Nobel.jpg|thumb]]`, has no `Fil:` prefix, so the old wiki showed a link, not a picture.

## Decisions

- 2026-12-05. Measure against the newest old-wiki text, not the database copy, so the pages synced today are judged by what they say now.
- 2026-12-05. A heading «says more» when it has a word that is neither a section word (Dykking, Beskrivelse, Linker, Historien, Om, av, …: `SECTION_WORDS` in `lib/doc/page-doc.ts`) nor a word of the page's title. The verdict for all 90 distinct replaced headings was printed and read: 33 kept (credits, «Dykkeplass A» to «E», «Dykk 1: Broene ved Nupselva», «Nødplakat»), the rest («Dykking», «Om Molde dykkeklubb», «Linker/Referanser») say no more than the section's title.
- 2026-12-05. A missing picture's caption is a line of text, not an empty picture: the archive has nothing to show, and the words then read as part of the page. "Bildet mangler:" says why the caption stands alone (listed in `docs/authored-content.md`).
- 2026-12-05. `navn` and `fax` leave `HANDLED_FIELDS` (`lib/labels.ts`), so the place page shows them under Annet and the editor lists them. No document had them before.
- 2026-12-05. Display gaps (text held in the document but not shown) and single cases are listed, not fixed: the views belong to other work, and single cases are better fixed by a person.

## Discoveries

- Text in the document but not shown (`coverage.ts --shown`, after): `tilgjengelighet` raw text when it parses (403 pages, 1,168 words: «meget lett gammel fergekai»); `dykkedybde` and `dybde` raw text (367 and 232 pages, mostly units); raw `nivå` («Alle»); `parkering` on clubs and shops (30 pages); `liv` items longer than 60 characters (9 pages); gas notes when no gas is offered (5 pages: «Gassfylling skjer hos Nemo»); infobox captions on pages with no picture (X5, Nor29, Trosbyfjorden); `gps` when there is no position (Hamo, HMS_Glowworm); facts on article pages, which show none (the four person pages, Norges_Dykkeforbund's address, phone, fax and org. no.).
- Semantic MediaWiki property links show their property name: `[[posisjon::60.14, 5.37]]` reads «posisjon::60.14, 5.37» on 20 pages (Jarbrugrotta «coordinates::66.93647, 15.13260», Salhus, Løvøya). Nothing is lost; the old wiki showed only the value.
- Only one gallery entry is not a picture: Short_Sunderland's `Short_Sunderland_model.mp4`, which the archive lacks; its caption is gone (a one-off).

## One-offs for a person

- Headings with nothing under them that are themselves content: Kippenes «Veien er nå stengt, det er satt opp bom 180m fra møteplass»; Golten_-_sør «GOLTEN SØR, STOREKLUBBEN»; Espevær «UFO-ringen», «Butikken»; Kompressor «Kompressorbilitets faktoren».
- Short_Sunderland: the caption of the missing 3D video («3D fotogrammetri-modell av vraket av sjøflyet Short Sunderland EJ138 WH-Y …»).
- Mistyped picture options read as captions: Tønsberg_Dykkeklubb «mid»; Lekteren_ved_Børsa and Texacobrygga «800x800pk»; each is now its picture's caption.
- D/S_Olof: malformed infobox `bilde`.
- Infobox values that are not what the field expects: Arendal_Dykkesenter `www` «Bedriften er konkurs» (the shop is bankrupt); `www` «Hasdel Undervannsklubb» (Hadsel), «Dykkegruppa NTNUI» (link texts that differ from the club's name); e-mail written to fool robots (Dive&fun «info(at)mallorcadiving.de», Topdal_Dykkeklubb «post AT topdaldk.no», Gjesdal «post(at)gjesdaldykk.net», Fotografit «info (a) fotografit.eu») or with notes (Kvitsøy «(formann)», Herøy, OSI and Alta «Styret …»); `posisjon` «mest mulig under vann» (Narvik), «Haugalandet» (Tysvær).
- A `facebook` value that is a name, not an address, links to facebook.com and the name's first word: Hadsel_Undervannsklubb (facebook.com/Hadsel), Nord_salten_dykkerklubb (/Nord), Stavanger_Dykkersenter (/Stavanger). Four old-style addresses (`http://www.facebook.com/#!/groups/293620300700296/`) lost everything after `#!` and link to facebook.com itself: Dykkersport_Lysaker, Leksvik_Dykkeklubb, Sogndal_Dykkarklubb, Soon_Fridykkerklubb.
- Tysvær_Sportsdykkerklubb: `luft` and `nitrox` «kommer» are read as offered (the notes now say «Luft: kommer. Nitrox: kommer»).
- HMS_Glowworm: the position «64.5, 63» lies outside Norway and was rejected; it is in no field.
- `{{Bilder af René B. Andersen}}` is used on pages but has no template page.
- Blomster_tabell, Vrak_tabell, Vrak_tabell_fylke and Trimix_vrak were lists made by a query (DPL), which the import made empty pages. Since 2026-12-06 they are not imported (`NOT_IMPORTED` in scripts/wiki/build-content.ts; owner: the overview's filters do their work). Their histories and the discussion of Vrak tabell stay in content/archive/. A query inside a page's text (Kvitsøy Dykkerklubb, SDK Dykkested Dokumentasjon) is dropped, as before.

## Import review · 2026-12-17

The ordered import now retains the Kippenes road closure and the four
infobox captions with no associated picture, including the Nor29 warning.
The Short Sunderland gallery keeps the missing video's credit. Organisation
articles retain dated public contact details in editable tables. The importer
leaves private email addresses out of these tables.

Access and depth fields show additional wording next to the standard label.
Six ambiguous depth descriptions keep the author's text without a guessed
maximum. A note-only gas field stays visible. Planned fills and closed
businesses no longer appear as currently offering those gases through tags.
A multiword Facebook name no longer creates a link to an unrelated first word.

The converter matched all 1,230 baseline documents. The content word check
counted 249,074 of 249,261 source words held (99.9%). Its separate estimate
of displayed words was 99.3%. Both exclude standard empty scaffolding.
They are approximate checks of text, with no claim that old observations,
contact details or dive conditions are current.
