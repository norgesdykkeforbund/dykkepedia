import { archiveIndex } from "@/lib/content/archive";

export const nameKey = (value: string) => value.normalize("NFKC").trim().replace(/[ _]+/g, " ").toLocaleLowerCase("nb-NO");

export function availableName(raw: string) {
  const name = raw.normalize("NFKC").trim().replace(/[ _]+/g, " ");
  if (!/^[\p{L}\p{N}][\p{L}\p{N} .-]{1,30}[\p{L}\p{N}]$/u.test(name)) return null;
  const key = nameKey(name);
  if (["admin", "administrator", "anonym", "dykkepedia", "moderator", "webmaster"].includes(key)) return null;
  for (const slug of archiveIndex().profile.values()) if (nameKey(slug.slice("Bruker:".length)) === key) return null;
  return name;
}

export const profileSlug = (name: string) => "Bruker:" + name.replaceAll(" ", "_");
