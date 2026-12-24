import { describe, expect, it } from "vitest";
import { type PageContext, buildPage, mediaKey } from "../scripts/wiki/lib/content/build-page";
import { parseDepth } from "../scripts/wiki/lib/content/normalize";
import { accessNote, depthNote } from "@/lib/format";
import { cleanTitle, inlineText } from "../scripts/wiki/lib/wikitext/inline";
import { parseWikiText } from "../scripts/wiki/lib/wikitext/parse";
import type { Block } from "../scripts/wiki/lib/wikitext/types";

const listTexts = (blocks: Block[]) => blocks.flatMap((block) => (block.type === "list" ? block.items.map((item) => inlineText(item.content)) : []));

describe("prose in the old infobox", () => {
  it.each(["5-20msv, 33-45msv", "Max dybde allerede 5 m fra land er 90m", "5- til ønsket dybde"])("keeps %s verbatim when there is no single depth range", raw => {
    expect(parseDepth(raw, "dive_site")).toEqual({ min: null, max: null, open: false, raw });
  });

  it("keeps qualifications without repeating a simple depth or access label", () => {
    expect(depthNote(parseDepth("8-42m", "wreck"))).toBeUndefined();
    expect(depthNote(parseDepth("0-16m i kløften, større dybder ut på havsiden", "dive_site"))).toContain("havsiden");
    expect(accessNote({ shore: true, boat: false, raw: "Fra land" })).toBeUndefined();
    expect(accessNote({ shore: true, boat: false, raw: "Fra land, privat vei" })).toBe("Fra land, privat vei");
  });
});

describe("the old wiki's maps", () => {
  it("keep their markers as a list, with names, descriptions and positions", () => {
    const { blocks } = parseWikiText(
      "== Kart ==\n<googlemap version=\"0.9\" lat=\"60.4\" lon=\"5.0\">\n(V) 60.435542, 5.052552\nD/S Spring\n(P) 60.436686, 5.052209\nParkering\n(F) 63.431378, 10.402637, Havsport\n<img src=http://example.no/b.jpg>\n- Luftfylling\n</googlemap>",
      { title: "Spring" }
    );
    expect(blocks[0]).toMatchObject({ type: "heading", text: "Kart" });
    expect(listTexts(blocks)).toEqual(["D/S Spring (60.435542, 5.052552)", "Parkering (60.436686, 5.052209)", "Havsport – - Luftfylling (63.431378, 10.402637)"]);
  });

  it("read Semantic Maps points too", () => {
    const { blocks } = parseWikiText("{{#display_points: 66.93647, 15.13260~Utløp (kilde);66.93796, 15.11539~Nedløp (sluk)}}", { title: "Jarbrugrotta" });
    expect(listTexts(blocks)).toEqual(["Utløp (kilde) (66.93647, 15.13260)", "Nedløp (sluk) (66.93796, 15.11539)"]);
  });

  it("leave a map of only the page's own position to the site's map", () => {
    expect(parseWikiText("== Kart ==\n<googlemap>\n59.732047, 5.699329\nVegar\n</googlemap>", { title: "Vegar" }).blocks).toEqual([]);
  });
});

describe("headings", () => {
  it("keeps a warning or statement written entirely in a heading", () => {
    const { blocks } = parseWikiText("==Dykkeforbud!==\n==Parkering er flyttet==\n==Film==\n==Kart==\n{{kart}}", { title: "Sted" });
    expect(blocks.flatMap(b => b.type === "heading" ? [b.text] : [])).toEqual(["Dykkeforbud!", "Parkering er flyttet"]);
  });

  it("keep a first-level heading whose text is under second-level ones", () => {
    const { blocks } = parseWikiText("=Bruk=\n==Fordeler==\nMindre nitrogen.", { title: "Nitrox" });
    expect(blocks.filter((block) => block.type === "heading").map((block) => (block.type === "heading" ? block.text : ""))).toEqual(["Bruk", "Fordeler"]);
  });

  it("still drop a heading with nothing under it", () => {
    const { blocks } = parseWikiText("==Film==\n\n==Dykket==\nTekst.", { title: "Sted" });
    expect(blocks.map((block) => block.type)).toEqual(["heading", "paragraph"]);
  });
});

describe("pages built from the old wiki", () => {
  const ctx: PageContext = {
    resolvePage: () => null,
    resolveMedia: (file) => (file.startsWith("Har") ? `images/${file}` : null),
    sizeOf: () => ({ width: 800, height: 600 }),
  };
  const build = (raw: string) => buildPage({ slug: "Sted", title: "Sted", raw, updated: null }, ctx).detail;
  const lines = (blocks: Block[]) => blocks.flatMap((block) => (block.type === "paragraph" ? [inlineText(block.content)] : []));
  const intro = "Et langt avsnitt om stedet, lengre enn førti tegn, som blir sidens sammendrag.";

  it("keeps prose in the caption field visible when no picture was specified", () => {
    const page = build("{{Infoboks dykkested\n|bildetekst=Vis hensyn til grunneier.\n}}\n==Dykket==\nVegg.");
    expect(page.imageCaption).toBeNull();
    expect(lines(page.blocks)).toEqual(["Vis hensyn til grunneier.", "Vegg."]);
  });

  it("retains credits for a video missing from an imported gallery", () => {
    const page = build("<gallery>File:Modell.mp4|Modell laget av klubben.\nFile:Har.jpg|Foto</gallery>");
    expect(lines(page.blocks)).toContain("Videoen mangler. Modell laget av klubben.");
  });

  it("keeps organisation contact details editable without publishing archive email addresses", () => {
    const page = build("{{Infoboks organisasjon\n|besokadresse=Kaien 3\n|epost=private@example.invalid\n}}\nInnledning.");
    expect(page.blocks.at(-1)).toMatchObject({ type: "table", rows: [
      [{ header: true, colspan: 2 }], [{ header: true }, { content: [{ v: "Kaien 3" }] }],
    ] });
    expect(JSON.stringify(page)).not.toContain("private@example.invalid");
  });

  it("never constructs a Facebook URL from the first word of a name or treats planned fills as available", () => {
    const page = build("{{Infoboks klubb\n|facebook=Et langt klubbnavn\n|luft=kommer\n|nitrox=planlagt\n}}");
    expect(page.contact?.facebook).toBeNull();
    expect(page.gas).toMatchObject({ air: false, nitrox: false, notes: "Luft: kommer. Nitrox: planlagt" });
  });

  it("keep the captions of pictures the archive lacks, once per page, below the summary", () => {
    const detail = build(
      `{{Infoboks dykkested\n|bilde=Mangler.jpg\n|bildetekst=Bratt vegg. Foto: Kari\n}}\n${intro}\n<gallery>\nMangler1.jpg|Foto: Ola\nMangler2.jpg|Foto: Ola\nHar.jpg|Torsk\n</gallery>\n== Dykking ==\n[[Fil:Mangler3.jpg|thumb|Foto: Ola]]\n[[Fil:Mangler4.jpg|thumb]]`
    );
    expect(lines(detail.blocks)).toEqual([intro, "Bildet mangler: Foto: Ola", "Bildet mangler: Bratt vegg. Foto: Kari"]);
    expect(detail.excerpt).toContain("Et langt avsnitt");
    // The picture shown at the top is the gallery's, with its own caption, not the missing one's.
    expect(detail.image).toMatchObject({ src: "images/Har.jpg" });
    expect(detail.imageCaption && inlineText(detail.imageCaption)).toBe("Torsk");
  });

  it("keep the infobox's name when it says more than the title, and what a gas field says besides yes", () => {
    const facts = (raw: string) => build(raw).facts.map((fact) => [fact.key, inlineText(fact.value)]);
    expect(facts("{{Infoboks vrak\n|navn=D/S Sted\n|fax=12 34 56 78\n}}")).toEqual([
      ["navn", "D/S Sted"],
      ["fax", "12 34 56 78"],
    ]);
    expect(facts("{{Infoboks vrak\n|navn=sted\n}}")).toEqual([]);
    expect(build("{{Infoboks klubb\n|luft=60kr pr fylling\n|nitrox=ja\n|luftbank=30.000\n}}").gas).toMatchObject({ air: true, nitrox: true, notes: "Luft: 60kr pr fylling. Luftbank: 30.000" });
  });

  it("join a picture's two captions when the infobox and the text both have one", () => {
    const detail = build(`{{Infoboks dykkested\n|bilde=Har.jpg\n|bildetekst=Torsk\n}}\n${intro}\n[[Fil:Har.jpg|thumb|Foto: Ola]]`);
    expect(detail.imageCaption?.map((node) => (node.t === "text" ? node.v : node.t))).toEqual(["Torsk", "br", "Foto: Ola"]);
  });
});

describe("file names", () => {
  it("match whether letters are composed or not, and without direction marks", () => {
    expect(mediaKey("Håkon_Funnen.jpg")).toBe(mediaKey("Håkon Funnen.jpg"));
    expect(mediaKey("Fil:Gulen.png‎")).toBe("gulen.png");
    expect(cleanTitle("Blackbill01.jpg‎")).toBe("Blackbill01.jpg");
  });

  it("read a picture link whose end slipped onto the next line", () => {
    const { blocks } = parseWikiText("[[Bilde:Har.jpg|Holmen, sett mot øst\n]]\n\nTekst.", { title: "Sted" });
    expect(blocks[0]).toMatchObject({ type: "image", image: { file: "Har.jpg" } });
  });
});

describe("infoboxes", () => {
  const ctx: PageContext = { resolvePage: () => null, resolveMedia: (file) => `images/${file}`, sizeOf: () => ({ width: 800, height: 600 }) };
  const build = (raw: string) => buildPage({ slug: "Sted", title: "Sted", raw, updated: null }, ctx).detail;

  it("take the first of several picture links as the page's picture, and put the rest at the top of the text", () => {
    const detail = build("{{Infoboks dykkested\n| bilde = [[Fil:A.jpg]]\n[[Fil:B.jpg]]\n| bildetekst = Fra veien\n}}\nTekst.");
    expect(detail.image).toMatchObject({ src: "images/A.jpg" });
    expect(detail.blocks[0]).toMatchObject({ type: "image", image: { src: "images/B.jpg" } });
  });

  it("put a second infobox into the text: its name, picture and values", () => {
    const detail = build(
      "{{Infoboks vrak\n| navn = Kjelløy\n| type = Fiskefartøy\n}}\n{{Infoboks vrak\n| navn = Bjarte\n| bilde = Bjarte.jpg\n| type = Taubåt\n| lengde = 25 meter\n| tilstand = Ukjent\n}}\nTekst."
    );
    expect(detail.facts.map((fact) => inlineText(fact.value))).toEqual(["Kjelløy", "Fiskefartøy"]);
    expect(detail.blocks.slice(0, 3)).toMatchObject([{ type: "paragraph", content: [{ t: "strong" }] }, { type: "image", image: { src: "images/Bjarte.jpg" } }, { type: "list" }]);
    expect(listTexts(detail.blocks)).toEqual(["Type: Taubåt", "Lengde (m): 25 meter"]);
  });
});

describe("line breaks and trailing pictures in prose", () => {
  const types = (blocks: Block[]) => blocks.map((block) => block.type);
  const firstParagraph = (blocks: Block[]) => (blocks[0].type === "paragraph" ? blocks[0].content : []);

  it("keeps a standalone <br> inside the paragraph when text resumes", () => {
    const { blocks } = parseWikiText("Første linje\n<br>\nandre linje", { title: "Sted" });
    expect(types(blocks)).toEqual(["paragraph"]);
    const content = firstParagraph(blocks);
    expect(content.filter((node) => node.t === "br")).toHaveLength(1);
    expect(inlineText(content)).toBe("Første linje andre linje");
  });

  it("discards a standalone <br> at a blank line, splitting the paragraph as before", () => {
    const { blocks } = parseWikiText("Første linje\n<br>\n\nandre linje", { title: "Sted" });
    expect(types(blocks)).toEqual(["paragraph", "paragraph"]);
    expect(firstParagraph(blocks).filter((node) => node.t === "br")).toHaveLength(0);
  });

  it("keeps a deliberate double break as two breaks", () => {
    const { blocks } = parseWikiText("Første\n<br>\n<br>\nandre", { title: "Sted" });
    expect(types(blocks)).toEqual(["paragraph"]);
    expect(firstParagraph(blocks).filter((node) => node.t === "br")).toHaveLength(2);
  });

  it("keeps trailing thumbnails with their prose instead of splitting it open", () => {
    const { blocks } = parseWikiText("Prosa her\nmer [[Fil:Har.jpg|thumb|Foto: Ola]]\nenda mer", { title: "Sted" });
    expect(types(blocks)).toEqual(["paragraph", "image"]);
    expect(inlineText(firstParagraph(blocks))).toBe("Prosa her mer enda mer");
  });

  it("leaves a standalone picture line where it stood", () => {
    const { blocks } = parseWikiText("Første\n\n[[Fil:Har.jpg|thumb|Foto: Ola]]\n\nAndre", { title: "Sted" });
    expect(types(blocks)).toEqual(["paragraph", "image", "paragraph"]);
  });

  it("still lifts a mid-line picture out of the running text", () => {
    const { blocks } = parseWikiText("Første [[Fil:Har.jpg|thumb|A]] andre", { title: "Sted" });
    expect(types(blocks)).toEqual(["image", "paragraph"]);
  });
});
