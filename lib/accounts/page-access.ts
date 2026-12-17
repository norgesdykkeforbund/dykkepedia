import { cookies } from "next/headers";
import { isProjectSlug } from "@/lib/wiki-namespaces";
import { session, sessionCookie } from "./session";

export async function canEditPage(slug: string) {
  if (!isProjectSlug(slug)) return true;
  return (await session((await cookies()).get(sessionCookie)?.value))?.admin === true;
}
