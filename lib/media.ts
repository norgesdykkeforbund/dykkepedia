import { createClient } from "@libsql/client";
import { storedPath } from "@/lib/legacy/media";
import { servablePath } from "@/lib/media-url";

const db = createClient({
  url: process.env.TURSO_DATABASE_URL ?? "file:data/dykkepedia.sqlite",
  authToken: process.env.TURSO_AUTH_TOKEN,
});

export async function getMedia(parts: string[]) {
  const path = servablePath(parts);
  const requested = path && storedPath(path);
  if (!requested) return null;

  const result = await db.execute({
    sql: "select content from media_files where path = ? limit 1",
    args: [requested],
  });
  const bytes = result.rows[0]?.content;
  return bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : null;
}
