# Licensing notice

Dykkepedia, <https://github.com/studentenesundervannsklubb/dykkepedia>

This repository holds three kinds of material, under different terms: the
code, the wiki's content, and the Dykkepedia name and logo. It also relies on
software, fonts and data services from others, listed at the end.

## 1. Code: AGPL-3.0-only

Copyright (C) 2026 the contributors to this repository.

The source code, configuration, scripts, tests and the site's own interface
text (the labels, hints and notices listed in `docs/authored-content.md`) are
free software: you can redistribute them and/or modify them under the terms of
the GNU Affero General Public License, version 3 only, as published by the
Free Software Foundation. They are distributed in the hope that they will be
useful, but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. The full text is in
[`LICENSE`](LICENSE).

If you run a modified version of this code for others over a network, the
licence requires you to offer them its source (section 13).

Wiki text that appears in code or tests (for example the level descriptions in
`lib/cmas.ts`, which come from the wiki's level pages, and wiki text used as
test input) stays under the content licence below.

## 2. Content: CC BY-NC-SA 3.0

The wiki's content is available under
[Creative Commons Navngivelse-Ikkekommersiell-DelPåSammeVilkår 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/deed.no)
(CC BY-NC-SA 3.0), unless stated otherwise. That was the licence in earlier
versions of Dykkepedia, and it still is, also for everything added since
(share alike). The site states it from `lib/licence.ts`.

This covers:

- `content/`: the pages (`docs.json`), the earlier version's archive in
  `content/archive/` (page histories, older versions, discussions, contributor
  pages, project pages and picture facts), and the indexes built from them
  (`media.json`, `redirects.json`, `display-copies.json`).
  `content/enrichment.json` (county, municipality and drive times) is derived
  from Geonorge and from OpenStreetMap data through OSRM; their terms (section
  5) apply to it as well.
- Page edits and discussions written on the site, stored in its database.
- Pictures served from the database (`/media/...`): the earlier version's
  uploads, and the photos and pictures uploaded on the site, unless the picture
  says otherwise.
  Some pictures were used with permission from their owners (listed on the
  page Dykkepedia:Tillatelser on the site) or say they were taken from another
  website; their own terms, as stated with the picture, apply.

The content belongs to its writers. Under the licence you must credit them. On
the site:

- every page has a changelog and a history (`/wiki/<side>/historikk`) that
  lists who wrote each version, from the earlier version of Dykkepedia and
  from this one;
- `/siste-endringer` lists every change across the site;
- every contributor has a profile (`/wiki/Bruker:<navn>`) with their edits and
  uploads;
- an enlarged picture shows its uploader and any credit given for it.

When you reuse content, credit «Dykkepedia og bidragsyterne» with a link to
the page and its history, name the licence, and share your version under the
same licence.

## 3. The Dykkepedia name and logo: not licensed

The name «Dykkepedia» and the Dykkepedia logo are not covered by the code
licence or by the content licence. The logo comes from the first version of
Dykkepedia (2008). These files hold it or are drawn from it (`docs/logo.md`
describes them):

- `public/logo/dykkepedia-*.svg`: every drawing, in both colourings
- `components/site-logo-markup.ts` and `components/site-logo.css`: the
  header's bubbles and where its pictures are (`components/site-logo.tsx`,
  which puts them in the page, is code)
- `app/icon.svg`, `app/favicon.ico`, `app/apple-icon.png`: the tab and
  home-screen icon
- `logo.png`
- `scripts/logo/original/*.png`, and the logo's shapes in `scripts/logo/parts.ts`
  (the build code in `scripts/logo/build.ts` is under the code licence)

A fork, or another site built from this code, needs its own name and logo.

## 4. Software and fonts from others

The packages below are not copied into this repository. The package manager
installs them (`bun.lock`), each under its own licence. The one font file
copied in, for the map's place names, is listed after them.

Runtime dependencies of the site (`package.json`), as locked when this notice
was written:

| Package | Version | Licence |
| --- | --- | --- |
| `@libsql/client` | 0.17.3 | MIT |
| `@simplewebauthn/browser`, `@simplewebauthn/server` | 14.2.0, 14.2.1 | MIT |
| `@tailwindcss/typography` | 0.5.19 | MIT |
| `@tiptap/core`, `@tiptap/pm`, `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extensions` and nine `@tiptap/extension-*` packages | 3.35.1 | MIT |
| `clsx` | 2.1.1 | MIT |
| [`ical.js`](https://github.com/kewisch/ical.js) | 2.2.1 | MPL-2.0 |
| `katex` | 0.19.1 | MIT |
| `lucide-react` (icons) | 0.468.0 | ISC |
| `maplibre-gl` (MapLibre GL JS, the map) | 6.20.0 | BSD-3-Clause |
| `next` | 16.5.3 | MIT |
| `nodemailer` | 10.6.7 | MIT-0 |
| `react`, `react-dom` | 19.2.6 | MIT |
| `tailwind-merge` | 2.6.1 | MIT |

The tools in `scripts/wiki/` add `image-size` 2.3.0 (MIT) and `katex` 0.19.1
(MIT).

Other licences among the transitive dependencies include Apache-2.0 (among them
`sharp`, the image resizer Next.js uses when it runs outside Vercel), BSD-2-
and BSD-3-Clause, 0BSD (`tslib`), "MIT OR Apache-2.0" (`@maplibre/mlt`),
CC-BY-4.0 (`caniuse-lite`, browser support data read at build time) and
LGPL-3.0-or-later (`@img/sharp-libvips-*`, the prebuilt libvips library
`sharp` loads). The development tools in `devDependencies` (TypeScript,
ESLint, Vitest, Tailwind CSS and others) build and check the code.

Fonts, loaded through `next/font/google` and served by the site:

- Bricolage Grotesque: SIL Open Font License 1.1
- IBM Plex Sans: SIL Open Font License 1.1

Copied into this repository: `public/glyphs/noto-sans-bold/` holds three
glyph ranges (0–255, 256–511 and 8192–8447: Latin-1, Latin Extended-A and
General Punctuation) of Noto Sans Bold 1.06, Copyright 2012 Google Inc., as
signed-distance-field glyphs for MapLibre, made by OpenMapTiles
(<https://github.com/openmaptiles/fonts>, release v2.0). The maps draw place
names with them (`components/map/layers.ts`, `LABEL_FONT`). SIL Open Font
License 1.1; the notice and the licence's full text are in
`public/glyphs/OFL.txt`, which is served beside them.

## 5. Data and services used at run time

The site calls these services while it runs. Their data stays under their own
terms, and the site credits them where it shows them: on `/om` (section «Data
og lisenser», `app/om/page.tsx`), in the footer, under the conditions on a
place page (`components/conditions/conditions-panel.tsx`) and in the map's
attribution (`components/map/layers.ts`).

| Service | Used for | Terms |
| --- | --- | --- |
| OpenStreetMap tiles (`tile.openstreetmap.org`) | The base map | © OpenStreetMap contributors, data under ODbL; the tiles under the OpenStreetMap Foundation's tile usage policy |
| Kartverket sea depth (`wms.geonorge.no`, dybdedata) | Depth layer from zoom 12 | © Kartverket, CC BY 4.0; marked «ikke for navigasjon» |
| Kartverket tide API (`vannstand.kartverket.no`) | Tides and water level | CC BY 4.0 |
| Geonorge kommuneinfo (`ws.geonorge.no/kommuneinfo`) | County and municipality, also at build time (`content/enrichment.json`) | CC BY 4.0 |
| Geonorge place names (`ws.geonorge.no/stedsnavn`, Kartverket's Sentralt stedsnavnregister) | Place search in the header (`app/api/steder/route.ts`) | CC BY 4.0 |
| Geonorge addresses (`ws.geonorge.no/adresser`, Kartverket's address register in Matrikkelen) | The address search that sets a position in the editor (`app/api/adresser/route.ts`) | CC BY 4.0 |
| MET Norway Locationforecast 2.0 and Oceanforecast 2.0 (`api.met.no`) | Weather and sea forecast | CC BY 4.0; MET's terms require an identifying User-Agent (`MET_USER_AGENT`) |
| Open-Meteo forecast and marine APIs | The last week's weather, the last 30 days' sea temperature | CC BY 4.0 |
| OSRM (`router.project-osrm.org` unless `ROUTING_URL` is set) | Drive times and the walk from the road | OSRM is BSD-2-Clause software; its routes come from OpenStreetMap data (ODbL); the public demo server is for light use only |

Pages can also embed videos and models from YouTube (`youtube-nocookie.com`),
Vimeo and Sketchfab, which load from those services under their terms, and
link to Google Maps for directions.

`tests/fixtures/` holds two recorded Geonorge answers and two recorded OSRM
answers as test input; the terms above apply to them.

## Norges Dykkeforbund

The footer wordmark in `public/logo/norges-dykkeforbund.png` comes from
[Norges Dykkeforbund](https://ndf.no/). The code and wiki content licences
do not cover this logo.
