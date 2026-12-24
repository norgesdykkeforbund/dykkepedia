import { newDoc } from "@/lib/doc/page-doc";
import type { Inline } from "@/lib/doc/model";

// The current site's introduction is separate from the historical Dykkepedia:Om.
const doc = newDoc("article", "Om Dykkepedia");

const text = (v: string): Inline => ({ t: "text", v });
const pageLink = (slug: string, label: string): Inline => ({ t: "link", kind: "page", href: slug, c: [text(label)] });

doc.sections[0].blocks = [
  { type: "paragraph", content: [{ t: "text", v: "De fleste dykkere har en utforskertrang fra start. Vi ønsker å oppdage en ny verden, nye skapninger, vrak, kulturminner og formasjoner. Formålet med Dykkepedia er å inspirere dykkere til å fortsette å utforske, dykke nye steder, bygge erfaring og utvikle seg som dykkere." }] },
  { type: "paragraph", content: [{ t: "text", v: "Alt du finner på Dykkepedia, er bidrag fra dykkere. Vi håper den nye versjonen gjør det enklere å bidra, at nye bidragsytere trer frem, og at tidligere bidragsytere finner ny motivasjon til å oppdatere og skrive artikler. Slik kan Dykkepedia fortsette å vokse, til felles glede og inspirasjon." }] },
  { type: "heading", level: 2, id: "historie", text: "Historie" },
  { type: "paragraph", content: [{ t: "text", v: "Dykkepedia ble startet i 2008 av teamet bak DIN (Diving-In-Norway.com), dykkeportalen som var i drift fra 2003 til 2008, som en wiki der norske dykkere kunne dele det de vet om dykkesteder og dykking. Forrige versjon av Dykkepedia lå på dykkepedia.com. Der skrev over 200 bidragsytere mer enn 1 200 sider, og sidene er med videre her." }] },
  { type: "heading", level: 2, id: "videre-lesing", text: "Videre lesing" },
  {
    type: "list",
    ordered: false,
    items: [
      { content: [pageLink("Dykkepedia:Om", "Om Dykkepedia"), text(" – Hvordan Dykkepedia ble til, fortalt i 2010")], children: [] },
      { content: [pageLink("Dykkepedia:Dykkepedia_Team", "Dykkepedia Team"), text(" – De som har drevet Dykkepedia")], children: [] },
      { content: [pageLink("Dykkepedia:Nyhetsbrev_1", "Nyhetsbrev 1"), text(" – Dykkepedia to år, januar 2011")], children: [] },
    ],
  },
  { type: "heading", level: 2, id: "kontakt", text: "Kontakt oss" },
  {
    type: "table",
    rows: [
      [
        { header: false, content: [text("NDF sentralbord")] },
        { header: false, content: [{ t: "link", kind: "external", href: "tel:+4721029000", c: [text("(+ 47) 21029000")] }] },
      ],
      [
        { header: false, content: [text("NDF epost")] },
        { header: false, content: [text("dykking [@] nif.idrett.no")] },
      ],
      [
        { header: false, content: [text("Webmaster telefon")] },
        { header: false, content: [{ t: "link", kind: "external", href: "tel:+4791752214", c: [text("(+ 47) 91 75 22 14")] }] },
      ],
      [
        { header: false, content: [text("Webmaster epost")] },
        { header: false, content: [text("skjefstad . joakim [@] gmail.com")] },
      ],
    ],
  },
];
export const aboutPage = { doc, updatedAt: null };
