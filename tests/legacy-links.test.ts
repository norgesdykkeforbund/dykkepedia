// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { getArchivedTalk } from "@/lib/content/archive";
import { resolveKnownSlug } from "@/lib/content/namespaces";
import { sectionAliases } from "@/lib/content/section-aliases";
import { getImportedDoc, getPage } from "@/lib/content/load";
import { oldWikiHistories, pageVersions } from "@/lib/history";
import { linkIndex } from "@/lib/legacy";
import { legacyHref } from "@/lib/legacy/links";
import { descriptionOnly, fileByName, filePage, legacyImage, storedPath } from "@/lib/legacy/media";
import { getPictureFacts } from "@/lib/pictures";
import { mediaUrl } from "@/lib/media-url";
import { wikiHref } from "@/lib/wiki-namespaces";
import { proxy } from "@/proxy";

const href = (title: string, query = "") => legacyHref(title, new URLSearchParams(query));

describe("old article links", () => {
  it.each([
    ["D/S_Afrika", "", "/wiki/Afrika"],
    ["D/S_Olof", "", "/wiki/D%2FS_Olof"],
    ["Diskusjon:D/S_Spring", "", "/wiki/Diskusjon:Spring"],
    ["Dykkepedia Team", "", "/wiki/Dykkepedia:Dykkepedia_Team"],
    ["Dykkepedia.com:Om", "", "/wiki/Dykkepedia:Om"],
    ["Dykkepedia.com:Personvern", "", "/om#personvern"],
    ["", "curid=10", "/wiki/Afrika"],
    ["", "title=Spring&action=history", "/wiki/Spring/historikk"],
    ["D/S_Afrika", "action=edit&returnto=https://other.invalid", "/wiki/Afrika/rediger"],
    ["Spesial:Søk", "search=Dykkepedia+Team", "/sok?q=Dykkepedia%20Team"],
    ["Spesial:Siste_endringer", "", "/siste-endringer"],
    ["Kategori:Dykkekurs", "", "/oversikt?kategori=Dykkekurs"],
    ["Category:Vrak", "", "/oversikt?type=vrak"],
    ["Dykkebutikker", "", "/oversikt?type=butikk"],
    ["Gassfylling", "", "/oversikt?kategori=Gassfylling"],
  ])("%s?%s", (title, query, expected) => expect(href(title, query)).toBe(expected));

  it("rejects unknown titles, object keys and invalid page IDs", () => {
    for (const title of ["//other.example", "constructor", "__proto__", "D/S_Bergit", "Fil:../x.jpg", "javascript:alert(1)"]) expect(href(title)).toBeNull();
    expect(href("Spring", "curid=-1")).toBeNull();
  });

  it("looks up the entire published title index by ID without redirecting off-site", () => {
    const missing: string[] = [];
    for (const [id, title] of linkIndex().pages) {
      const url = href("", "curid=" + id);
      if (!url) missing.push(title);
      else if (!/^\/(?!\/)/.test(url)) throw new Error(title);
    }
    expect(missing.sort()).toEqual(["BUGLIST", "Dykkewiki_todolist", "Dykkewiki_todolist_utført", "Sandbox"]);
  });

  it("redirects aliases before caching without catching the canonical spelling, history or edit", () => {
    const response = (path: string) => proxy(new NextRequest("https://dykkepedia.com/wiki/" + path));
    expect(response("Fmf").headers.get("location")).toBe("https://dykkepedia.com/wiki/FMF");
    expect(response("FMF").headers.get("location")).toBeNull();
    expect(response("Fmf?oldid=44").headers.get("location")).toBeNull();
    expect(response("Fmf?action=edit").headers.get("location")).toBeNull();
    expect(response("Dykkepedia.com:Personvern").headers.get("location")).toBe("https://dykkepedia.com/om#personvern");
  });
});

describe("permanent links and diffs", () => {
  it("uses the target of a recorded redirect without confusing it with the article history", () => {
    expect(href("Alta_dykkeklubb", "oldid=22")).toBe("/wiki/Alta_dykkerklubb");
    expect(href("", "oldid=22")).toBe("/wiki/Alta_dykkerklubb");
    expect(href("Spring", "oldid=22")).toBe("/wiki/Spring/historikk?mangler=22");
    expect(href("Alta_dykkeklubb", "oldid=22&diff=prev")).toContain("mangler=22");
  });

  it("distinguishes earlier wiki IDs from v2 edits and resolves title-free links", () => {
    expect(href("Spring", "oldid=1139")).toBe("/wiki/Spring/historikk?vis=import");
    expect(href("Dykkepedia.com:Om", "oldid=1546")).toBe("/wiki/Dykkepedia:Om/historikk?vis=import");
    expect(href("Spesial:Permanent_lenke/6355")).toBe("/wiki/Angeltveit/historikk?vis=w6355");
    expect(href("", "oldid=6356")).toBe("/wiki/Angeltveit/historikk?vis=import");
    expect(href("Angeltveit", "oldid=1139")).toBe("/wiki/Angeltveit/historikk?mangler=1139");
    expect(href("Spring", "oldid=99999999")).toBe("/wiki/Spring/historikk?mangler=99999999");
    expect(href("", "oldid=99999999")).toBeNull();
  });

  it("orders revisions and rejects diffs across two unrelated titles", () => {
    const expected = "/wiki/Angeltveit/historikk?fra=w6355&til=import";
    for (const query of ["diff=6356", "diff=6356&oldid=6355", "diff=cur&oldid=6355", "diff=prev&oldid=6356", "diff=next&oldid=6355"]) {
      expect(href("Angeltveit", query)).toBe(expected);
    }
    expect(href("Special:Diff/6355/6356")).toBe(expected);
    expect(href("Angeltveit", "diff=1139&oldid=6355")).toContain("mangler=");
  });

  it("keeps the author and revision of a discussion filed under a new title", async () => {
    const today = "Diskusjon:Larvik_Dykkeklubb";
    expect(href("Diskusjon:Svenner_Dykkeklubb", "oldid=1485")).toBe(wikiHref(today) + "/historikk?vis=import");
    const versions = await pageVersions(today, { imported: true, saved: false });
    expect(versions[0].at).toEqual(oldWikiHistories()["Diskusjon:Svenner_Dykkeklubb"].revisions[0].at);
  });

  it("addresses every version with a published document", () => {
    let checked = 0;
    for (const [title, history] of Object.entries(oldWikiHistories())) {
      const slug = resolveKnownSlug(title);
      if (!slug || !getImportedDoc(slug)) continue;
      if (title.startsWith("Diskusjon:") && getArchivedTalk(slug)?.source.replaceAll(" ", "_") !== title) continue;
      for (const { id } of history.revisions) {
        const key = history.base === id ? "import" : "w" + id;
        expect(href(title, "oldid=" + id)).toBe(wikiHref(slug) + "/historikk?vis=" + key);
        checked++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(1470);
  });

  it("preserves the earlier dot escapes and sources in heading text", () => {
    const { kind, blocks } = getPage("Spring")!;
    const aliases = sectionAliases(kind, blocks);
    expect(aliases.get("kjørerute")).toContain("Kj.C3.B8rerute");
    expect(aliases.get("sjøforklaringen")).toEqual(expect.arrayContaining(["cite_ref-2", "Sj.C3.B8forklaringen_.5B2.5D"]));
    expect(aliases.get("referanser")).toEqual(expect.arrayContaining(["cite_note-1", "cite_note-2"]));
  });
});

describe("legacy media", () => {
  it("resolves all NFC and NFD file names to the exact stored key", () => {
    const paths = Object.keys(getPictureFacts());
    expect(paths.length).toBeGreaterThanOrEqual(2097);
    for (const path of paths) {
      const name = path.split("/").pop()!;
      expect(storedPath(path.normalize())).toBe(path);
      expect(filePage("Fil:" + name.normalize("NFD"))).toBe(path);
      expect(legacyImage(path.normalize().split("/").slice(1))).toBe(mediaUrl(path));
    }
  });
  it("preserves file aliases, captions and credit links without guessing between case variants", () => {
    expect(href("Image:Palime.jpg")).toBe("/wiki/Fil:Vegesack.jpg");
    expect(href("Spesial:Filsti/Ds_spring1.JPG")).toBe("/media/images/4/41/Ds_spring1.JPG");
    expect(fileByName("Ju52.jpg")).not.toEqual(fileByName("Ju52.JPG"));
    expect(fileByName("JU52.JpG")).toBeNull();
    expect(descriptionOnly("File:Short_Sunderland_model.mp4")?.blocks.length).toBeGreaterThan(0);
    expect(fileByName("Short_Sunderland_model.mp4")).toBeNull();
  });
  it("does not forward extra paths or arbitrary remote targets", () => {
    expect(legacyImage(["..", "41", "Ds_spring1.JPG"])).toBeNull();
    expect(legacyImage(["4", "41", "x/../Ds_spring1.JPG"])).toBeNull();
    expect(legacyImage(["thumb", "4", "41", "Ds_spring1.JPG", "not-a-thumb"])).toBeNull();
    expect(href("Spesial:Filsti/https://other.example")).toBeNull();
  });
});
