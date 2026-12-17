import { newDoc } from "@/lib/doc/page-doc";

// The current site's introduction is separate from the historical Dykkepedia:Om.
const doc = newDoc("article", "Om Dykkepedia");
doc.sections[0].blocks = [
  { type: "paragraph", content: [{ t: "text", v: "Vi håper at engasjerte dykkere vil ønske å dele sin kunnskap og erfaringer på Dykkepedia slik at siden kan bli en levende og nyttig dykkewiki. Spennende dykkesteder, informasjon om dykkekurs eller ekspertråd angående dykkeutstyr er typisk godt wiki stoff som mange vil ha glede av." }] },
  { type: "heading", level: 2, id: "historie", text: "Historie" },
  { type: "paragraph", content: [{ t: "text", v: "Dykkepedia ble startet i 2008 av teamet bak DIN (Diving-In-Norway.com), dykkeportalen som var i drift fra 2003 til 2008, som en wiki der norske dykkere kunne dele det de vet om dykkesteder og dykking. Forrige versjon av Dykkepedia lå på dykkepedia.com. Der skrev over 200 bidragsytere mer enn 1 200 sider, og sidene er med videre her." }] },
];
export const aboutPage = { doc, updatedAt: null };
