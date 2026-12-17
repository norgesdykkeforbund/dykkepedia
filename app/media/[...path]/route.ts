import { getMedia } from "@/lib/media";
import { stripMetadata, pictureKind } from "@/lib/upload/strip-metadata";

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const media = await getMedia((await params).path);
  const bytes = media && stripMetadata(media);
  const kind = bytes && pictureKind(bytes);
  if (!bytes || !kind) return new Response(null, { status: 404 });

  // Large archive images can exceed the host's buffered response limit.
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
  return new Response(body, {
    headers: {
      "content-type": "image/" + kind,
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}
