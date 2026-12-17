/**
 * Metadata stripping shared by the media route and public data dump.
 *
 * The earlier version's originals carry camera metadata: names, work e-mail
 * addresses, a phone number, positions and serial numbers
 * (docs/publication-review.md, findings 1 and 11). The dump keeps the
 * pictures and nothing about the people behind them, so each file is
 * rewritten without its metadata; the pixels are not touched.
 *
 * - JPEG: only the colour segments stay (JFIF, ICC profile, Adobe; see
 *   lib/upload/jpeg.ts), plus an EXIF block holding nothing but the
 *   orientation when the picture is stored turned.
 * - PNG: text, EXIF and time chunks are left out.
 * - GIF: comments and XMP blocks are left out.
 *
 * A file that can't be read as one of these returns null and is left out of
 * the dump: what can't be checked isn't published.
 */
import { exifFacts, parseExif } from "@/lib/upload/exif";
import { exifBlock, readJpeg, writeJpeg } from "@/lib/upload/jpeg";

export type PictureKind = "jpeg" | "png" | "gif";

export function pictureKind(bytes: Uint8Array): PictureKind | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(bytes, [...ascii("GIF87a")]) || startsWith(bytes, [...ascii("GIF89a")])) return "gif";
  return null;
}

/** The picture without its metadata, or null when it can't be read. */
export function stripMetadata(bytes: Uint8Array): Uint8Array | null {
  switch (pictureKind(bytes)) {
    case "jpeg":
      return stripJpeg(bytes);
    case "png":
      return stripPng(bytes);
    case "gif":
      return stripGif(bytes);
    default:
      return null;
  }
}

function stripJpeg(bytes: Uint8Array): Uint8Array | null {
  const file = readJpeg(bytes);
  if (!file) return null;
  const block = exifBlock(file);
  const { orientation } = exifFacts(block ? parseExif(block) : null);
  return writeJpeg(file, orientation === 1 ? null : orientationExif(orientation));
}

/** An EXIF block (TIFF, big-endian) with one tag: Orientation. */
export function orientationExif(orientation: number): Uint8Array {
  return new Uint8Array([
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // "MM", 42, first directory at 8
    0x00, 0x01, // one entry
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, orientation >> 8, orientation & 0xff, 0x00, 0x00, // Orientation, SHORT, 1
    0x00, 0x00, 0x00, 0x00, // no further directory
  ]);
}

const PNG_DROPPED = new Set(["tEXt", "zTXt", "iTXt", "eXIf", "tIME"]);

function stripPng(bytes: Uint8Array): Uint8Array | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const kept: Uint8Array[] = [bytes.subarray(0, 8)];
  let at = 8;
  let ended = false;
  while (at + 12 <= bytes.length) {
    const length = view.getUint32(at);
    const end = at + 12 + length;
    if (end > bytes.length) return null;
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    if (!PNG_DROPPED.has(type)) kept.push(bytes.subarray(at, end));
    at = end;
    if (type === "IEND") {
      ended = true;
      break;
    }
  }
  return ended ? concat(kept) : null;
}

function stripGif(bytes: Uint8Array): Uint8Array | null {
  const kept: Uint8Array[] = [];
  const flags = bytes[10];
  if (flags === undefined) return null;
  let at = 13 + (flags & 0x80 ? 3 * 2 ** ((flags & 0x07) + 1) : 0);
  kept.push(bytes.subarray(0, at));
  /** The end of the data sub-blocks starting at `from`, after their 0 terminator; -1 when cut short. */
  const subBlocksEnd = (from: number) => {
    let index = from;
    while (index < bytes.length) {
      const size = bytes[index];
      if (size === 0) return index + 1;
      index += size + 1;
    }
    return -1;
  };
  while (at < bytes.length) {
    const introducer = bytes[at];
    if (introducer === 0x3b) {
      kept.push(bytes.subarray(at, at + 1));
      return concat(kept);
    }
    if (introducer === 0x21) {
      const label = bytes[at + 1];
      const end = subBlocksEnd(at + 2);
      if (end < 0) return null;
      const isXmp = label === 0xff && String.fromCharCode(...bytes.subarray(at + 3, at + 14)) === "XMP DataXMP";
      if (label !== 0xfe && !isXmp) kept.push(bytes.subarray(at, end));
      at = end;
      continue;
    }
    if (introducer === 0x2c) {
      const local = bytes[at + 9];
      if (local === undefined) return null;
      const start = at + 10 + (local & 0x80 ? 3 * 2 ** ((local & 0x07) + 1) : 0) + 1; // + LZW minimum code size
      const end = subBlocksEnd(start);
      if (end < 0) return null;
      kept.push(bytes.subarray(at, end));
      at = end;
      continue;
    }
    return null;
  }
  return null;
}

function* ascii(text: string) {
  for (const char of text) yield char.charCodeAt(0);
}

function startsWith(bytes: Uint8Array, prefix: number[]) {
  return prefix.length <= bytes.length && prefix.every((byte, index) => bytes[index] === byte);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
