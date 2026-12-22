/** Shared with the public export. The media file can contain a stale snapshot of edits. */
export const editsConfig = process.env.EDITS_DATABASE_URL !== undefined
  ? { url: process.env.EDITS_DATABASE_URL, authToken: process.env.EDITS_AUTH_TOKEN }
  : { url: process.env.TURSO_DATABASE_URL ?? "file:data/edits.sqlite", authToken: process.env.TURSO_AUTH_TOKEN };

export const localEdits = editsConfig.url.startsWith("file:");
