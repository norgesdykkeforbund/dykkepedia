import { createClient } from "@libsql/client";
import { storedPath } from "@/lib/legacy/media";
import { servablePath } from "@/lib/media-url";

// A build without media must not open or create a database while collecting routes.
let db: ReturnType<typeof createClient> | undefined;

export async function getMedia(parts: string[]) {
  const path = servablePath(parts);
  const requested = path && storedPath(path);
  if (!requested) return null;

  db ??= createClient({
    url: process.env.TURSO_DATABASE_URL ?? "file:data/dykkepedia.sqlite",
    authToken: process.env.TURSO_AUTH_TOKEN,
  });
  const result = await db.execute({
    sql: "select content from media_files where path = ? limit 1",
    args: [requested],
  });
  const bytes = result.rows[0]?.content;
  return bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : null;
}
