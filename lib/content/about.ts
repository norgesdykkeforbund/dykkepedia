import { newDoc } from "@/lib/doc/page-doc";

// The current site's introduction is separate from the historical Dykkepedia:Om.
const doc = newDoc("article", "Om Dykkepedia");
doc.sections[0].blocks = [
  { type: "paragraph", content: [{ t: "text", v: "De fleste dykkere har en utforskertrang fra start. Vi ønsker å oppdage en ny verden, nye skapninger, vrak, kulturminner og formasjoner. Formålet med Dykkepedia er å inspirere dykkere til å fortsette å utforske, dykke nye steder, bygge erfaring og utvikle seg som dykkere." }] },
  { type: "paragraph", content: [{ t: "text", v: "Alt du finner på Dykkepedia, er bidrag fra dykkere. Vi håper den nye versjonen gjør det enklere å bidra, at nye bidragsytere trer frem, og at tidligere bidragsytere finner ny motivasjon til å oppdatere og skrive artikler. Slik kan Dykkepedia fortsette å vokse, til felles glede og inspirasjon." }] },
  { type: "heading", level: 2, id: "historie", text: "Historie" },
  { type: "paragraph", content: [{ t: "text", v: "Dykkepedia ble startet i 2008 av teamet bak DIN (Diving-In-Norway.com), dykkeportalen som var i drift fra 2003 til 2008, som en wiki der norske dykkere kunne dele det de vet om dykkesteder og dykking. Forrige versjon av Dykkepedia lå på dykkepedia.com. Der skrev over 200 bidragsytere mer enn 1 200 sider, og sidene er med videre her." }] },
];
export const aboutPage = { doc, updatedAt: null };
