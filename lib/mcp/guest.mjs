// One disposable process per request. Only QuickJS WebAssembly evaluates guest
// source. No host functions, module loader, file handles or network are provided.
import { getQuickJS } from "quickjs-emscripten";
import { readFileSync } from "node:fs";

const { tool, code, data } = JSON.parse(readFileSync(0, "utf8"));
const engine = await getQuickJS();
const vm = engine.newContext();
vm.runtime.setMemoryLimit(48 * 1024 * 1024);
vm.runtime.setMaxStackSize(256 * 1024);
const deadline = performance.now() + 600;
vm.runtime.setInterruptHandler(() => performance.now() > deadline);
const input = vm.newString(data);
vm.setProp(vm.global, "input", input);
input.dispose();

const api = `
const dykkepedia = (() => {
  const { pages, photos, text } = JSON.parse(input);
  const radians = deg => deg * Math.PI / 180;
  function distance(a, b) {
    const h = Math.sin(radians(b.lat-a.lat)/2)**2 + Math.cos(radians(a.lat))*Math.cos(radians(b.lat))*Math.sin(radians(b.lon-a.lon)/2)**2;
    return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
  }
  return { request({ path, method = "GET", query = {} }) {
    if (method !== "GET") throw Error("GET only");
    const { slug, kind, q, lat, lon, radiusKm } = query;
    if (path === "/photos") return photos.filter(p => !slug || p.slugs.includes(slug));
    if (path === "/text") return text.filter(p => !slug || p.slug === slug);
    const hits = pages.filter(p => (!kind || p.kind === kind) && (!slug || p.slug === slug) &&
      (!q || p.title.toLowerCase().includes(q.toLowerCase())));
    if (path === "/pages") return hits;
    if (path !== "/nearby") throw Error("Unknown path");
    if (![lat,lon,radiusKm].every(Number.isFinite) || Math.abs(lat)>90 || Math.abs(lon)>180 || radiusKm<0) throw Error("Expected lat, lon, radiusKm");
    return hits.filter(p => p.lat != null && p.lon != null).map(p => ({...p, distanceKm:distance(p,query)}))
      .filter(p => p.distanceKm <= radiusKm).sort((a,b) => a.distanceKm-b.distanceKm);
  }};
})();
`;
const setup = tool === "search" ? "const spec = JSON.parse(input);" : api;
// Serialize inside the guest. Never traverse a guest object or promise from Node.
const script = `${setup}
delete globalThis.input;
(async () => JSON.stringify(await (${code}\n)()))()`;
const result = vm.evalCode(script, "query.js");
if (result.error) process.exit(1);
const jobs = vm.runtime.executePendingJobs(1000);
if (jobs.error) process.exit(1);
const state = vm.getPromiseState(result.value);
if (state.type !== "fulfilled" || vm.typeof(state.value) !== "string") process.exit(1);
const json = vm.getString(state.value);
if (Buffer.byteLength(json) > 32768) process.exit(2);
process.stdout.write(json);
