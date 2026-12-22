import { archiveIndex } from "@/lib/content/archive";

export const nameKey = (value: string) => value.normalize("NFKC").trim().replace(/[ _]+/g, " ").toLocaleLowerCase("nb-NO");

export function accountName(raw: string, legacy = false) {
  const name = raw.normalize("NFKC").trim().replace(/[ _]+/g, " ");
  if (!/^[\p{L}\p{N}][\p{L}\p{N} .-]{0,30}[\p{L}\p{N}]$/u.test(name)) return null;
  if (!legacy && [...name].length < 3) return null;
  const key = nameKey(name);
  if (["admin", "administrator", "anonym", "dykkepedia", "moderator", "webmaster"].includes(key)) return null;
  return name;
}

export function availableName(raw: string) {
  const name = accountName(raw);
  if (!name) return null;
  const key = nameKey(name);
  for (const slug of archiveIndex().profile.values()) if (nameKey(slug.slice("Bruker:".length)) === key) return null;
  return name;
}

export const profileSlug = (name: string) => "Bruker:" + name.replaceAll(" ", "_");
