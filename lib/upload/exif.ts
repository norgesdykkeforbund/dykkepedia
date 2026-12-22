/**
 * EXIF: reading the facts an upload needs (date taken, GPS position,
 * orientation, the camera's author) and rebuilding the block for a resized
 * copy. Runs in the browser and on the server (plain Uint8Array).
 *
 * EXIF is a small TIFF file: a header with the byte order, then directories
 * (IFDs) of tagged values. IFD0 describes the picture and points to the
 * Exif IFD (camera settings), which points to the Interoperability IFD, and
 * to the GPS IFD. IFD1 is an embedded thumbnail.
 *
 * Rebuilding keeps every tag of IFD0, Exif, Interop and (when chosen) GPS,
 * copied byte for byte in the original byte order, except tags that describe
 * the original file's layout (which no longer holds after resizing), the
 * maker's private notes (MakerNote: offsets into the original file, which
 * break when moved) and embedded XMP/IPTC/Photoshop blocks (which can carry
 * the position again). Orientation is set to 1, since the pixels are drawn
 * upright, and the pixel size to the new one. The thumbnail (IFD1) is left out.
 */

import { exifDateTaken, parseExifDate } from "@/lib/exif";

export type ExifEntry = { tag: number; type: number; count: number; /** Raw value bytes in the block's byte order. */ value: Uint8Array };

export type ExifData = {
  littleEndian: boolean;
  ifd0: ExifEntry[];
  exif: ExifEntry[];
  interop: ExifEntry[];
  gps: ExifEntry[];
};

export type GpsPosition = { lat: number; lon: number };

export type ExifFacts = {
  /** 1–8 as in the EXIF standard; 1 is upright. */
  orientation: number;
  /** Wall-clock time the camera recorded, "YYYY-MM-DDTHH:MM:SS", no time zone. */
  takenAt: string | null;
  /** The camera's Artist (or Windows' author) field, trimmed; null when empty. */
  artist: string | null;
  gps: GpsPosition | null;
};

const TYPE_SIZES: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };

const TAG = {
  orientation: 0x0112,
  artist: 0x013b,
  exifPointer: 0x8769,
  gpsPointer: 0x8825,
  interopPointer: 0xa005,
  dateTimeOriginal: 0x9003,
  pixelX: 0xa002,
  pixelY: 0xa003,
  xpAuthor: 0x9c9d,
} as const;

/**
 * Left out of a rebuilt block: the original file's layout (size, strips,
 * tiles, thumbnail pointers), points in its pixel grid, padding, the maker's
 * private notes, and embedded XMP, IPTC and Photoshop blocks.
 */
const DROPPED = new Set([
  0x0100, 0x0101, 0x0102, 0x0103, 0x0106, 0x0111, 0x0115, 0x0116, 0x0117, 0x011c, 0x0142, 0x0143, 0x0144, 0x0145, 0x014a, 0x0201, 0x0202, 0x02bc, 0x83bb, 0x8649,
  0x8773, 0x9214, 0xa214, 0x927c, 0xc4a5, 0xea1c, 0xea1d,
]);

const MAX_ENTRIES = 500;

class Reader {
  view: DataView;
  constructor(
    readonly bytes: Uint8Array,
    readonly littleEndian: boolean
  ) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  u16(at: number) {
    return this.view.getUint16(at, this.littleEndian);
  }
  u32(at: number) {
    return this.view.getUint32(at, this.littleEndian);
  }
}

/** One directory's entries; null when it does not fit in the block. */
function readIfd(reader: Reader, offset: number, seen: Set<number>): ExifEntry[] | null {
  const { bytes } = reader;
  if (seen.has(offset) || offset < 8 || offset + 2 > bytes.length) return null;
  seen.add(offset);
  const count = reader.u16(offset);
  if (count > MAX_ENTRIES || offset + 2 + count * 12 > bytes.length) return null;
  const entries: ExifEntry[] = [];
  for (let index = 0; index < count; index++) {
    const at = offset + 2 + index * 12;
    const tag = reader.u16(at);
    const type = reader.u16(at + 2);
    const valueCount = reader.u32(at + 4);
    const size = TYPE_SIZES[type];
    if (!size || valueCount === 0 || valueCount > bytes.length) continue;
    const length = size * valueCount;
    const start = length <= 4 ? at + 8 : reader.u32(at + 8);
    if (start + length > bytes.length) continue;
    entries.push({ tag, type, count: valueCount, value: bytes.slice(start, start + length) });
  }
  return entries;
}

/** The pointer a tag holds (LONG or IFD type, one value), or null. */
function pointer(reader: Reader, entries: ExifEntry[], tag: number): number | null {
  const entry = entries.find((item) => item.tag === tag);
  if (!entry || entry.count !== 1 || (entry.type !== 4 && entry.type !== 13)) return null;
  return new DataView(entry.value.buffer, entry.value.byteOffset, 4).getUint32(0, reader.littleEndian);
}

/** The directories of an EXIF block (the TIFF part after "Exif\0\0"), or null when it is not one. */
export function parseExif(block: Uint8Array): ExifData | null {
  if (block.length < 8) return null;
  const order = String.fromCharCode(block[0], block[1]);
  if (order !== "II" && order !== "MM") return null;
  const reader = new Reader(block, order === "II");
  if (reader.u16(2) !== 42) return null;
  const seen = new Set<number>();
  const ifd0 = readIfd(reader, reader.u32(4), seen);
  if (!ifd0) return null;
  const sub = (entries: ExifEntry[], tag: number) => {
    const offset = pointer(reader, entries, tag);
    return offset === null ? [] : (readIfd(reader, offset, seen) ?? []);
  };
  const exif = sub(ifd0, TAG.exifPointer);
  return { littleEndian: reader.littleEndian, ifd0, exif, interop: sub(exif, TAG.interopPointer), gps: sub(ifd0, TAG.gpsPointer) };
}

/* Reading values ----------------------------------------------------------------- */

function view(entry: ExifEntry) {
  return new DataView(entry.value.buffer, entry.value.byteOffset, entry.value.byteLength);
}

/** ASCII by the standard; UTF-8 in practice, or Latin-1 from older cameras and software. */
function text(entry: ExifEntry | undefined): string | null {
  if (!entry || (entry.type !== 2 && entry.type !== 7 && entry.type !== 1)) return null;
  let value: string;
  try {
    value = new TextDecoder("utf-8", { fatal: true }).decode(entry.value);
  } catch {
    value = new TextDecoder("windows-1252").decode(entry.value);
  }
  return cleanField(value);
}

/** Without NULs, control characters and padding; null when nothing is left. */
function cleanField(value: string): string | null {
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned === "" ? null : cleaned;
}

function rationals(entry: ExifEntry | undefined, littleEndian: boolean): number[] | null {
  if (!entry || (entry.type !== 5 && entry.type !== 10) || entry.count < 1) return null;
  const data = view(entry);
  const values: number[] = [];
  for (let index = 0; index < entry.count; index++) {
    const signed = entry.type === 10;
    const top = signed ? data.getInt32(index * 8, littleEndian) : data.getUint32(index * 8, littleEndian);
    const bottom = signed ? data.getInt32(index * 8 + 4, littleEndian) : data.getUint32(index * 8 + 4, littleEndian);
    if (bottom === 0) return null;
    values.push(top / bottom);
  }
  return values;
}

function short(entry: ExifEntry | undefined, littleEndian: boolean): number | null {
  if (!entry) return null;
  if (entry.type === 3) return view(entry).getUint16(0, littleEndian);
  if (entry.type === 4) return view(entry).getUint32(0, littleEndian);
  return null;
}

/** "2021:06:03 22:13:47" → "2021-06-03T22:13:47"; null for blanks and impossible dates. */
export function exifDateTime(value: string | null): string | null {
  return value ? parseExifDate(value) : null;
}

function gpsPosition(data: ExifData): GpsPosition | null {
  const find = (tag: number) => data.gps.find((entry) => entry.tag === tag);
  const degrees = (values: number[] | null) => (values && values.length >= 1 ? values[0] + (values[1] ?? 0) / 60 + (values[2] ?? 0) / 3600 : null);
  const lat = degrees(rationals(find(2), data.littleEndian));
  const lon = degrees(rationals(find(4), data.littleEndian));
  if (lat === null || lon === null || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  // 0,0 is what some cameras write without a fix.
  if (lat === 0 && lon === 0) return null;
  const south = text(find(1))?.toUpperCase() === "S";
  const west = text(find(3))?.toUpperCase() === "W";
  return { lat: south ? -lat : lat, lon: west ? -lon : lon };
}

/** Windows' author field: UTF-16 little-endian bytes, whatever the block's byte order. */
function xpText(entry: ExifEntry | undefined): string | null {
  if (!entry || (entry.type !== 1 && entry.type !== 7) || entry.value.length < 2) return null;
  return cleanField(new TextDecoder("utf-16le").decode(entry.value.subarray(0, entry.value.length - (entry.value.length % 2))));
}

/** What the upload uses from a block. */
export function exifFacts(data: ExifData | null): ExifFacts {
  if (!data) return { orientation: 1, takenAt: null, artist: null, gps: null };
  const in0 = (tag: number) => data.ifd0.find((entry) => entry.tag === tag);
  const inExif = (tag: number) => data.exif.find((entry) => entry.tag === tag);
  const orientation = short(in0(TAG.orientation), data.littleEndian);
  return {
    orientation: orientation && orientation >= 1 && orientation <= 8 ? orientation : 1,
    // A scan can be digitized decades after the original photograph.
    takenAt: exifDateTime(text(inExif(TAG.dateTimeOriginal))),
    artist: (text(in0(TAG.artist)) ?? xpText(in0(TAG.xpAuthor)))?.slice(0, 100) ?? null,
    gps: gpsPosition(data),
  };
}

/** Carry a PNG or XMP capture date through the browser's conversion to JPEG.
 * Never copy an XMP packet or any other private fields from the fallback. */
export function withCaptureDate(data: ExifData | null, bytes: Uint8Array): ExifData | null {
  if (data && exifFacts(data).takenAt) return data;
  const date = exifDateTaken(bytes);
  if (!date) return data;
  const base = data ?? { littleEndian: true, ifd0: [], exif: [], gps: [], interop: [] };
  const value = new TextEncoder().encode(date.replaceAll("-", ":").replace("T", " ") + "\0");
  const original = { tag: TAG.dateTimeOriginal, type: 2, count: value.length, value };
  return { ...base, exif: [...base.exif.filter(entry => entry.tag !== TAG.dateTimeOriginal), original] };
}

/* Rebuilding ----------------------------------------------------------------------- */

export type RebuildOptions = {
  /** Keep the GPS directory. Only kept when it holds a position. */
  keepGps: boolean;
  /** The new picture's size, written to PixelXDimension/PixelYDimension. */
  width: number;
  height: number;
};

function uint(value: number, bytes: 2 | 4, littleEndian: boolean): Uint8Array {
  const out = new Uint8Array(bytes);
  const data = new DataView(out.buffer);
  if (bytes === 2) data.setUint16(0, value, littleEndian);
  else data.setUint32(0, value, littleEndian);
  return out;
}

/** A new EXIF block for the resized, upright copy (see the top of this file for what is kept). */
export function rebuildExif(data: ExifData, options: RebuildOptions): Uint8Array {
  const le = data.littleEndian;
  const keep = (entries: ExifEntry[]) => entries.filter((entry) => !DROPPED.has(entry.tag) && entry.tag !== TAG.exifPointer && entry.tag !== TAG.gpsPointer && entry.tag !== TAG.interopPointer);

  const gps = options.keepGps && gpsPosition(data) ? keep(data.gps) : [];
  const interop = keep(data.interop);
  const exif = keep(data.exif)
    .filter((entry) => entry.tag !== TAG.pixelX && entry.tag !== TAG.pixelY)
    .concat([
      { tag: TAG.pixelX, type: 4, count: 1, value: uint(options.width, 4, le) },
      { tag: TAG.pixelY, type: 4, count: 1, value: uint(options.height, 4, le) },
    ]);
  const ifd0 = keep(data.ifd0).filter((entry) => entry.tag !== TAG.orientation);
  if (data.ifd0.some((entry) => entry.tag === TAG.orientation)) ifd0.push({ tag: TAG.orientation, type: 3, count: 1, value: uint(1, 2, le) });

  // Directories are written in this order; pointers are filled in once the offsets are known.
  type Dir = { entries: ExifEntry[]; children: Array<{ tag: number; dir: Dir }> };
  const interopDir: Dir = { entries: interop, children: [] };
  const exifDir: Dir = { entries: exif, children: interop.length > 0 ? [{ tag: TAG.interopPointer, dir: interopDir }] : [] };
  const gpsDir: Dir = { entries: gps, children: [] };
  const root: Dir = {
    entries: ifd0,
    children: [{ tag: TAG.exifPointer, dir: exifDir }, ...(gps.length > 0 ? [{ tag: TAG.gpsPointer, dir: gpsDir }] : [])],
  };
  const order: Dir[] = [root, exifDir, ...(interop.length > 0 ? [interopDir] : []), ...(gps.length > 0 ? [gpsDir] : [])];

  // Each directory: count, 12-byte entries, next-IFD offset, then its values longer than four bytes (word aligned).
  const even = (value: number) => value + (value % 2);
  const sizeOf = (dir: Dir) => {
    const count = dir.entries.length + dir.children.length;
    const values = dir.entries.reduce((sum, entry) => sum + (entry.value.length > 4 ? even(entry.value.length) : 0), 0);
    return 2 + count * 12 + 4 + values;
  };
  const offsets = new Map<Dir, number>();
  let total = 8;
  for (const dir of order) {
    offsets.set(dir, total);
    total = even(total + sizeOf(dir));
  }

  const out = new Uint8Array(total);
  const data2 = new DataView(out.buffer);
  out.set(le ? [0x49, 0x49] : [0x4d, 0x4d], 0);
  data2.setUint16(2, 42, le);
  data2.setUint32(4, 8, le);
  for (const dir of order) {
    const start = offsets.get(dir)!;
    const entries = [...dir.entries, ...dir.children.map(({ tag, dir: child }) => ({ tag, type: 4, count: 1, value: uint(offsets.get(child)!, 4, le) }))].sort((a, b) => a.tag - b.tag);
    data2.setUint16(start, entries.length, le);
    let valueAt = start + 2 + entries.length * 12 + 4;
    entries.forEach((entry, index) => {
      const at = start + 2 + index * 12;
      data2.setUint16(at, entry.tag, le);
      data2.setUint16(at + 2, entry.type, le);
      data2.setUint32(at + 4, entry.count, le);
      if (entry.value.length <= 4) out.set(entry.value, at + 8);
      else {
        data2.setUint32(at + 8, valueAt, le);
        out.set(entry.value, valueAt);
        valueAt += even(entry.value.length);
      }
    });
    // Next-IFD offset stays 0: no thumbnail directory.
  }
  return out;
}
