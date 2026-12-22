/**
 * Getting a photo ready to upload, in the browser: read its EXIF from the
 * original file, decode it, draw it upright and smaller on a canvas, and
 * encode two JPEGs: a large one (long side 2048 px, under 1.9 MB, so a
 * request stays well under Vercel's 4.5 MB body limit and the stored file
 * under 2 MB) and a small one for lists (640 px). Neither carries metadata;
 * `largeJpeg()` adds the rebuilt EXIF (lib/upload/exif.ts) at upload time,
 * with or without the GPS position.
 *
 * Browser only (canvas, createImageBitmap). The server checks the result
 * again (lib/upload/sanitize.ts).
 */
import { exifFacts, parseExif, rebuildExif, withCaptureDate, type ExifData, type ExifFacts } from "@/lib/upload/exif";
import { MAX_EXIF_BYTES, exifBlock, readJpeg, writeJpeg } from "@/lib/upload/jpeg";
import { orientationToApply, orientationTransform, orientedSize, swapsSides } from "@/lib/upload/orientation";

export const PREPARE_DEFAULTS = {
  /** Long side of the large copy, in pixels. */
  large: 2048,
  /** Long side of the small copy. */
  small: 640,
  /** The large copy is made smaller until it fits. */
  maxBytes: 1_900_000,
  /** Files larger than this are not opened at all. */
  maxInputBytes: 60 * 1024 * 1024,
};

export type PrepareOptions = Partial<typeof PREPARE_DEFAULTS>;

export type PreparedPhoto = {
  /** The original file's name, for showing. */
  name: string;
  /** The large copy: upright JPEG without metadata. */
  large: Uint8Array;
  width: number;
  height: number;
  /** The small copy: upright JPEG without metadata. */
  small: Blob;
  smallWidth: number;
  smallHeight: number;
  /** An object URL of the small copy, for previews. Free it with `disposePhoto`. */
  previewUrl: string;
  /** From the original: date taken, GPS position, author, orientation. */
  facts: ExifFacts;
  /** The original's EXIF, rebuilt into the large copy by `largeJpeg`. */
  exif: ExifData | null;
};

/** A message for the uploader, in Norwegian. */
export class PhotoError extends Error {}

type Decoded = { source: CanvasImageSource; width: number; height: number; close: () => void };

/** Decodes with the browser's own EXIF handling switched on, as `<img>` does. */
async function decode(blob: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      // Some browsers decode a format only through <img>; try that below.
    }
  }
  const url = URL.createObjectURL(blob);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
  return { source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => URL.revokeObjectURL(url) };
}

/** A 2 × 1 px JPEG marked Orientation 6: decoded as 1 × 2 when the browser turns pictures itself. */
const PROBE =
  "/9j/4AAQSkZJRgABAQAAAQABAAD/4QAiRXhpZgAATU0AKgAAAAgAAQESAAMAAAABAAYAAAAAAAD/2wBDAFA3PEY8MlBGQUZaVVBfeMiCeG5uePWvuZHI////////////////////////////////////////////////////2wBDAVVaWnhpeOuCguv/////////////////////////////////////////////////////////////////////////wAARCAABAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAT/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/ALQAf//Z";

let turns: Promise<boolean> | null = null;
function browserTurns(): Promise<boolean> {
  turns ??= (async () => {
    const bytes = Uint8Array.from(atob(PROBE), (char) => char.charCodeAt(0));
    const probe = await decode(new Blob([bytes], { type: "image/jpeg" }));
    probe.close();
    return probe.width === 1 && probe.height === 2;
  })().catch(() => true);
  return turns;
}

function canvas(width: number, height: number) {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  const context = element.getContext("2d");
  if (!context) throw new PhotoError("Nettleseren kan ikke gjøre bildet mindre.");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  return { element, context };
}

/** Within `side` on its longest side, never enlarged. */
function fit(width: number, height: number, side: number) {
  const scale = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * The picture drawn upright at `target` size (upright). Large reductions
 * are done in halves first, which keeps fine detail from turning into
 * jagged noise.
 */
function draw(picture: Decoded, orientation: number, target: { width: number; height: number }): HTMLCanvasElement {
  // The size to reach before turning: the target with the sides swapped back for quarter turns.
  const unturned = swapsSides(orientation) ? { width: target.height, height: target.width } : target;
  let source: CanvasImageSource = picture.source;
  let width = picture.width;
  let height = picture.height;
  while (width / 2 >= unturned.width && height / 2 >= unturned.height) {
    const half = canvas(Math.round(width / 2), Math.round(height / 2));
    half.context.drawImage(source, 0, 0, half.element.width, half.element.height);
    source = half.element;
    width = half.element.width;
    height = half.element.height;
  }
  const out = canvas(target.width, target.height);
  // A transparent PNG would otherwise turn black in a JPEG.
  out.context.fillStyle = "#fff";
  out.context.fillRect(0, 0, target.width, target.height);
  out.context.setTransform(...orientationTransform(orientation, unturned.width, unturned.height));
  out.context.drawImage(source, 0, 0, unturned.width, unturned.height);
  return out.element;
}

function encode(element: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => element.toBlob((blob) => (blob ? resolve(blob) : reject(new PhotoError("Kunne ikke lagre bildet."))), "image/jpeg", quality));
}

/** Reads, turns, resizes and encodes a photo the visitor picked. Throws `PhotoError` with a message to show. */
export async function preparePhoto(file: File, options: PrepareOptions = {}): Promise<PreparedPhoto> {
  const settings = { ...PREPARE_DEFAULTS, ...options };
  if (file.size > settings.maxInputBytes) throw new PhotoError(`Bildet er for stort (over ${Math.round(settings.maxInputBytes / 1024 / 1024)} MB).`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const jpeg = readJpeg(bytes);
  const block = jpeg ? exifBlock(jpeg) : null;
  const exif = withCaptureDate(block ? parseExif(block) : null, bytes);
  const facts = exifFacts(exif);

  let picture: Decoded;
  try {
    picture = await decode(file);
  } catch {
    throw new PhotoError("Kunne ikke åpne bildet. Bruk et vanlig bilde (JPEG eller PNG).");
  }
  try {
    const stored = jpeg ? { width: jpeg.width, height: jpeg.height } : { width: picture.width, height: picture.height };
    const orientation = jpeg ? orientationToApply(facts.orientation, stored, picture, await browserTurns()) : 1;
    const upright = orientedSize(orientation, picture.width, picture.height);

    let side = settings.large;
    let quality = 0.85;
    let large: Blob;
    let size: { width: number; height: number };
    for (;;) {
      size = fit(upright.width, upright.height, side);
      large = await encode(draw(picture, orientation, size), quality);
      if (large.size <= settings.maxBytes) break;
      if (quality > 0.7) quality -= 0.08;
      else if (side > 1024) side = Math.round(side * 0.8);
      else throw new PhotoError("Bildet ble for stort selv etter at det ble gjort mindre.");
    }
    const smallSize = fit(upright.width, upright.height, settings.small);
    const small = await encode(draw(picture, orientation, smallSize), 0.82);
    return {
      name: file.name,
      large: new Uint8Array(await large.arrayBuffer()),
      width: size.width,
      height: size.height,
      small,
      smallWidth: smallSize.width,
      smallHeight: smallSize.height,
      previewUrl: URL.createObjectURL(small),
      facts,
      exif,
    };
  } finally {
    picture.close();
  }
}

/** The large copy with the original's EXIF rebuilt into it: GPS only when `keepGps` and the photo has a position. */
export function largeJpeg(photo: PreparedPhoto, keepGps: boolean): Blob {
  const file = readJpeg(photo.large);
  if (!file) throw new PhotoError("Kunne ikke lagre bildet.");
  let exif = photo.exif ? rebuildExif(photo.exif, { keepGps: keepGps && photo.facts.gps !== null, width: photo.width, height: photo.height }) : null;
  if (exif && exif.length > MAX_EXIF_BYTES) exif = null;
  return new Blob([writeJpeg(file, exif) as Uint8Array<ArrayBuffer>], { type: "image/jpeg" });
}

export function disposePhoto(photo: PreparedPhoto | null) {
  if (photo) URL.revokeObjectURL(photo.previewUrl);
}
