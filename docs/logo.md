# The logo and the tab icon

The owner's requests of 2026-12-05: the original logo, upscaled and redrawn rather than replaced; an arrow that does not waste the header's height; movement only on hover, with bubbles from the diver; a square icon for the tab; every drawing kept in both colourings.

## Goal

The 2008 logo (`scripts/logo/original/Dykkepedia_logo.png`, 577 × 122 px) as clean vector files that stay the same logo: straight stems, true curves, one corner radius, the diver as he was. In the header the word «Dykkepedia» is as large as the 56 px row allows and sits in its middle; when the logo is hovered or focused the diver breathes out bubbles. The header's picture is a file the browser keeps; only the bubbles are in the page. The browser tab has an icon that reads at 16 px.

## The files

`bun scripts/logo/build.ts` writes all of them from the geometry in `scripts/logo/parts.ts`. Change a shape in `parts.ts` (coordinates are the original bitmap's, so a part can be laid over it), or a box, an arrow, a colour or the bubbles in `build.ts`, and run it again. `--variations <dir>` also writes the five variations the owner chose between.

In `public/logo/`, every drawing in both colourings: `-on-light` is the original (black diver, letters black to blue), `-on-dark` the inverted one (white diver, letters white to sky blue). None has movement inside except the one named so. The site's header shows two of them (`logo-short-on-dark.svg` from 480 px, `mark-on-dark.svg` below); the rest are the copies to hand out and to use elsewhere.

| File (`public/logo/dykkepedia-…`) | What it is |
| --- | --- |
| `logo-on-light.svg`, `logo-on-dark.svg` | The logo as it was drawn in 2008, with the long arrow. |
| `logo-short-on-light.svg`, `logo-short-on-dark.svg` | The same with the short arrow; `-on-dark` is the drawing in the site's header. |
| `mark-on-light.svg`, `mark-on-dark.svg` | The diver holding the D; `-on-dark` is what the header shows below 480 px. |
| `tagline-on-light.svg`, `tagline-on-dark.svg` | The 2010 picture: «…alt om dykking!» under the arrow and the flag on the diver. |
| `icon-on-dark.svg`, `icon-on-light.svg` | The square icon. It brings its own ground: the navy tile with the white diver (the tab icon), and a white tile with the black diver for dark surroundings. |
| `bubbles-on-dark.svg` | The header's row (navy included) with the hover's bubbles stopped mid-rise. The two bubbles files exist on dark only: they show the header, and the bubbles are white. |
| `bubbles-animated-on-dark.svg` | The same with the bubbles rising for ever (CSS inside the file): for showing the hover outside the site. |

What the site itself uses:

| File | What it is |
| --- | --- |
| `public/logo/dykkepedia-logo-short-on-dark.svg`, `public/logo/dykkepedia-mark-on-dark.svg` | The header's pictures, in an `<img>` (`components/site-logo.tsx`); kept by browsers for a day (`next.config.ts`). |
| `components/site-logo-markup.ts` | The two pictures' paths and sizes, and the five bubbles as markup, written into every page over the picture. |
| `components/site-logo.css` | The CSS that moves the bubbles. |
| `app/icon.svg`, `app/favicon.ico` (16 + 32 px), `app/apple-icon.png` (180 px, square) | The tab and home-screen icon (Next's file conventions). |

## Checks

- Each letter outline covers its original to 99 % or better (intersection over union against the bitmap's alpha): D 0.996, y 0.995, k 0.993, e 0.991, p 0.994, d 0.996, i 0.993, a 0.991.
- The tagline's ink in the redraw and in the 2010 bitmap: x 287–535 against 288–535, y 143–175 in both, word gaps at the same columns.
- Chromium, the real `/om` page at 340, 360, 390, 430, 479, 480, 560, 768 and 1280 px, before and after the logo moved into the page: the header, the logo link, the menu, the search field and the page's width are where they were, to a tenth of a pixel. From 560 px the word runs from 14.6 to 39.4 px of the 56 px row (middle 27.0), capitals 25 px high (20 with the original arrow).
- Hover with a mouse at 1280, 520, 390 and 340 px: ten animations start (five bubbles, rise and wobble), every visible bubble stays inside the row through the whole run (sampled every 40 ms), layout unchanged before, during and after, nothing moving 6 s after the pointer came to rest. Keyboard focus starts the same and shows the ring. With `prefers-reduced-motion: reduce`: no animation on hover or focus. Touch (no hover): a tap starts nothing.
- The frozen bubbles file against the looping one stopped at the same moment: the same five circles to 0.04 px.
- `/favicon.ico`, `/icon.svg` and `/apple-icon.png` answer 200 and are the three icon links in the page's head.
- The layout and hover checks give the same results on the development server and on a production build served with `next start`; the pages log no errors, and no warnings but the browser's about preloaded fonts (development only).
- `bun run typecheck`, `bun run lint`, `bun run test`, and a production build (`next build`).

## Decisions

- 2026-12-05. The letters are built, not traced: for each letter a sharp-cornered outline 2 px inside the final edge, drawn with a round-joined 4 px stroke in the letter's own paint. That gives every outer corner the same radius, which is how the original looks, and keeps stems straight. Cap line, baseline, x-height and stem width are shared; «k» and «e» are drawn once and placed twice (the bitmap's own copies are 50.3 and 92.0 px apart). The tracer's output this replaces wobbled along every stem.
- 2026-12-05. No font is used. Each of the 731 installed faces was scored letter by letter against the bitmap; the best reached 0.875 (Hiragino W8, Gill Sans Bold, Arial Black), none close enough to be the face.
- 2026-12-05. The diver is traced, since he is a drawing: separated from the D by colour (he is black, the letters a known gradient), enlarged and traced smoothly. The D is whole under him. On navy a 1.5 px gap is cut out of the D around him, or the white diver melts into the pale top of the letter.
- 2026-12-05. The gradient is measured down the «k» stem, black at the cap line to #004bbe at the foot of the «p» (it is not quite linear: six stops). The arrow is flat #004bbe, as in the original. On navy: white to #6fa8ff.
- 2026-12-05. Header: the short arrow (variation 2 of five; the owner's choice). The original arrow makes the picture twice the height of the word, so at 40 px the capitals were 20 px and the word sat in the top half of the row. Ending the arrow level with the diver's hands (head at 80 %) gives 25 px capitals in the same 40 px, and the picture is moved down 5.5 px so the word, cap line to baseline, is centred. Two sizes (33 px from 480, 40 px from 560) keep it clear of the menu. Below 480 px the header shows the mark, the diver holding the D (the owner: the mark for phones, the square only where a square is needed).
- 2026-12-05. Movement only on hover (the owner), so the logo is drawn into the page: a picture in an `<img>` cannot be reached by the link's `:hover`. One drawing serves both sizes: the mark is its left 178 units, shown by leaving out the word and the arrow (class `dl-w`) in a span as wide as the mark. `components/site-logo.tsx` is a server component handed to the header from the layout, so the drawing is in the HTML and not in the scripts. The focus ring is drawn on the span around the drawing, inside its edge: a ring around the link, which is as high as the row, was cut off by the top of the window.
- 2026-12-05, later the same day. The picture is a file again, and only the bubbles are in the page (the owner: "why not load logo as svg file?"). The whole drawing cost 17 KB of HTML on every page (Discoveries); the bubbles alone are 0.5 KB. The header shows `logo-short-on-dark.svg` from 480 px and `mark-on-dark.svg` below, chosen by a `<picture>` source, both with their width and height and in a span with the same aspect ratio, so nothing moves while they load. The bubbles are an `<svg>` laid over the picture's left end with the mark's viewBox (2 5 178 91): at the picture's height its units are the picture's at both sizes, so they leave the same mouth. Their CSS and the focus ring are unchanged. The files' names carry no hash, so they are kept a day (`Cache-Control: max-age=86400, stale-while-revalidate`), not for ever.
- 2026-12-05. The hover: the diver breathes out. Five bubbles leave his mouth in 0.8 s, rise through the gap between the tank and the D, wobble, grow and fade above the cap line; a bubble takes 1.4 s, and after three breaths it stops by itself, since the pointer can rest on the logo and keyboard focus can stay on it. Under `a:hover` only where the device hovers (`@media (hover: hover)`), under `a:focus-visible` everywhere, and not at all with `prefers-reduced-motion: reduce`. Where only the mark shows, the row's upper edge is nearer (the mark is drawn larger), so the bubbles rise 70 % as far. The earlier movement on load (the diver gliding in, the arrow dropping) is gone: on hover it would first make the diver vanish, and the bubbles are enough.
- 2026-12-05, later. The breaths play to their end (the owner: "bubbles should not disappear instantly, but fade out normally"). Hover or keyboard focus sets `data-dl` on the link and the end of the last bubble's rise removes it (`components/site-header.tsx`), so leaving early no longer cuts the bubbles off; they rise and fade as usual, about 5 s from the start. Checked in Chromium: hover 0.6 s and leave, the ten animations go on, the last ends at 5.0 s, nothing is left visible; none with reduced motion.
- 2026-12-05, later still. Leaving stops the breathing (the owner: "no more bubbles after mouse leave" but "existing ones get to go away"). On leaving (pointer, or keyboard focus), `lastBreath` in `components/site-header.tsx` cancels the bubbles still waiting their turn and lets each rising one finish its current rise; then `data-dl` comes off, and starts again if the pointer is back. The bubbles still don't run for readers who ask for reduced motion (macOS: Accessibility → Display → Reduce motion), as before.
- 2026-12-05. The square icon is the diver holding the D on the navy tile (the owner's choice; a D with the arrow as its opening was made first and is gone). The mark is twice as wide as high, so whole it is small in a square and the fins are thin lines: the tile is cropped around the D, the diver's tank, body and arms fill the left and the bottom, and his legs leave by the left edge. The D is drawn again on a 64 grid in steps of 4 (9 × 8 px at 16 px, strokes of 2 px) so its edges fall on pixel edges at 16 and 32 px. The diver is the logo's own outline at half size, drawn 2 units heavier so his notches close and the tank is two whole pixels at 16 px. The home-screen icon is the same, square and opaque; the phone rounds it.
- 2026-12-05 (owner: "half diver is ok"). The tight crop stays for every icon: `favicon.ico`, `icon.svg` and the 180 px `apple-icon.png`. The home-screen icon does not get the looser crop.
- 2026-12-05. Every drawing is kept in both colourings in `public/logo/` (the owner), named `dykkepedia-<drawing>-on-light.svg` and `-on-dark.svg` after the ground the colouring is for. The two icons bring their ground with them, so their names follow the diver's colour like the rest.
- 2026-12-07. The header and the tiles are Norges Dykkeforbund's navy, #001947, the colour ndf.no paints its header (the owner: "use ndf", after comparing it beside the Alfa flag's #003298, «dykker nede», which was committed first as 1999e01 and never deployed). The earlier `--primary` was meant to be #001947 (its comment said so) but painted #071c47; now it is the exact colour.

## Discoveries

- The header's navy as the browser painted it was #071c47 (sampled from a screenshot), not the #13235a first assumed, and not the #001947 its comment named. Since 2026-12-07 `--primary` is oklch(0.2299 0.0924 259.73), which converts back to #001947 exactly.
- The 2010 picture (`scripts/logo/original/Dykkepedialogoupdate.png`) is the 2008 logo unchanged with the tagline in slanted Impact under the arrow and a small Norwegian flag on the diver's hip, its cross nearer the right edge (the hoist is on the right). The tagline files reproduce both.
- The drawing in the page cost 17 KB of HTML on every page: 4.8 KB gzipped, 3.0 KB with Brotli (`/om` from a production build: 66.9 KB as built, 49.8 KB with the drawing cut out). The markup is in the page twice, 8.4 KB as elements and 8.8 KB in the data Next sends for the server-rendered tree. As a picture it was 8.6 KB, fetched once and kept by the browser.
- A media query inside an SVG shown through `<img>` did not see `prefers-reduced-motion` (Chromium, preference emulated). It no longer matters for the site, whose movement is in the page's own CSS; `bubbles-animated-on-dark.svg` may therefore move for a reader who asked for less motion, wherever it is shown as a picture.
- The bubbles use the CSS properties `translate` and `scale` beside `transform` (Chrome 104, Firefox 72, Safari 14.1 and later). In an older browser they would appear at the mouth and fade there without rising.
- The icon's crop costs the diver his fins at every size, 180 px included. Two looser crops were drawn and set beside it: with the legs and one fin inside the tile the D is 7 × 6 px at 16 px, with the whole mark about 5 px, and at 16 px the diver is no clearer in either. The owner kept the tight crop for all three (Decisions, 2026-12-05).
- With the picture as a file and only the bubbles inline (production build, `/om`): 51.3 KB of HTML instead of 67.1 (8.5 KB gzipped instead of 12.8). The logo's markup in the page is 1.15 KB, of which the bubbles' `<svg>` is 0.5 KB, plus its copy in the data for the server-rendered tree. Checked in Chromium against the build before the change at 340, 360, 390, 430, 479, 480, 560, 768 and 1280 px: the header, the link, the focus-ring span, the menu, the search and the page's width are where they were, the picture's box is the same height at the same place (below 480 px now as wide as the mark, 70.4 or 82.1 px, where the drawing was 577 units wide and cut off by the span), the five bubbles start at the same place to 0.1 px, and the pixels differ only in edge anti-aliasing. Hover and keyboard focus start ten animations (five bubbles, rise and wobble); with `prefers-reduced-motion: reduce`, none.
- In the header, depth marks along the arrow come out under 1 px and the tagline 5 px high: both are variations for large sizes only.
- The hover and the icon were checked in Chromium only; Safari and Firefox were not available. The tab strips in the renders are drawn by a page, not a browser's own.
- `sharp`, which the build script uses for the PNG and ICO files, comes with Next and is not a dependency of its own.
- The fitting scripts (parametric letters, the optimiser, the font scan, the diver's separation) were throwaway and are not in the repository; `parts.ts` is the source from here on.

## Narrow header · 2026-12-17

At 313 CSS pixels the navigation wrapped below the mark and the search input ended at y=151 in a 104 px header. Use two explicit grid rows below 1024 px, tighter links below 360 px and the existing desktop flex row. Keep section destinations below the sticky header using `--sticky-top`. Check the logo, menu and search together at 313, 320, 360, 480, 1024 and 1360 px. Follow #bilder and open search while scrolled.

## Beta header

The generator adds red vector lettering to the two on-dark beta SVGs.
Use `<SiteLogo />` without the `beta` prop in the wiki layout to switch
back to the original wordmark and compact mark. The separate federation
wordmark appears only in the footer.

## Facebook artwork

Run `bun scripts/logo/facebook.ts` to export PNGs and self-contained SVGs
to `dist/dykkepedia-facebook/`. The profile uses the compact mark with
room for a circular crop. Keep the cover centred. The illustrated wreck
is fictional. The second cover uses the wiki's
depth contours. The Facebook assets omit the site's beta label.

The feed and story images include the site address as paths. The two
transparent logos are for placement on light and dark backgrounds.
These exports stay outside the website and Git.

For the screenshot cover and post, run `bun scripts/logo/facebook.ts <directory>`
with three signed-out PNG captures at twice CSS size. Use `map.png` for
`/` at 850 × 630 CSS pixels and `plura.png` and `spring.png` for
`/wiki/Plura` and `/wiki/Spring` at 450 × 900. Wait for the map and
photos to load. These crops assume a 56 px header and a 15 px scrollbar
on the articles. Review framing and credits after any layout change.
Keep captures and exports out of Git. Include the supplied credits with
the images when publishing.
