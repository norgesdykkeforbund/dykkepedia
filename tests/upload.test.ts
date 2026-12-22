// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { exifDateTime, exifFacts, parseExif, rebuildExif, type ExifData } from "@/lib/upload/exif";
import { exifBlock, metadataIn, readJpeg, writeJpeg } from "@/lib/upload/jpeg";
import { orientationToApply, orientedSize } from "@/lib/upload/orientation";
import { UploadRejected, sanitizeJpeg } from "@/lib/upload/sanitize";

/**
 * The fixtures are tiny pictures carrying, byte for byte, the metadata
 * segments of three photos in the old wiki's store: an iPhone 11 Pro photo
 * (big-endian EXIF, Orientation 6, GPS, XMP), a Canon IXUS (little-endian,
 * Orientation 8, MakerNote) and one with an Artist field. Each has junk
 * after its end marker. In artist.jpg the phone number its camera-owner
 * field carried is replaced by zeros of the same length.
 */
const fixture = (name: string) => new Uint8Array(fs.readFileSync(path.join(__dirname, "fixtures", name)));
const contains = (bytes: Uint8Array, text: string) => Buffer.from(bytes).includes(Buffer.from(text, "latin1"));
const parsed = (bytes: Uint8Array) => {
  const file = readJpeg(bytes)!;
  return parseExif(exifBlock(file)!)!;
};

/** What the browser upload does: the pixels drawn upright, EXIF rebuilt with Orientation 1. */
function asUploaded(name: string, keepGps: boolean) {
  const file = readJpeg(fixture(name))!;
  const data = parseExif(exifBlock(file)!)!;
  return writeJpeg(file, rebuildExif(data, { keepGps, width: file.width, height: file.height }));
}

describe("readJpeg", () => {
  it("reads the size from the frame header and cuts what follows the end marker", () => {
    const bytes = fixture("iphone-o6-gps.jpg");
    const file = readJpeg(bytes)!;
    expect([file.width, file.height]).toEqual([64, 48]);
    const rewritten = writeJpeg(file, null);
    expect(rewritten.at(-2)).toBe(0xff);
    expect(rewritten.at(-1)).toBe(0xd9);
    expect(contains(rewritten, "trailing")).toBe(false);
  });

  it("refuses what is not a whole JPEG", () => {
    const bytes = fixture("artist.jpg");
    expect(readJpeg(new TextEncoder().encode("<svg></svg>"))).toBeNull();
    expect(readJpeg(bytes.subarray(0, 2000))).toBeNull();
    expect(readJpeg(bytes.subarray(0, bytes.length - 12))).toBeNull();
  });
});

describe("exifFacts", () => {
  it("reads an iPhone's big-endian block: orientation, date taken and position", () => {
    const data = parsed(fixture("iphone-o6-gps.jpg"));
    expect(data.littleEndian).toBe(false);
    const facts = exifFacts(data);
    expect(facts.orientation).toBe(6);
    expect(facts.takenAt).toBe("2021-06-03T22:13:47");
    expect(facts.artist).toBeNull();
    expect(facts.gps?.lat).toBeCloseTo(59 + 25 / 60 + 3.1197 / 3600, 6);
    expect(facts.gps?.lon).toBeCloseTo(5 + 15 / 60 + 38.3699 / 3600, 6);
  });

  it("reads a Canon's little-endian block", () => {
    const data = parsed(fixture("canon-o8.jpg"));
    expect(data.littleEndian).toBe(true);
    expect(exifFacts(data)).toEqual({ orientation: 8, takenAt: "2007-08-28T12:22:18", artist: null, gps: null });
  });

  it("never mistakes the time a scan was digitized for the photo date", () => {
    const data = parsed(fixture("canon-o8.jpg"));
    data.exif = data.exif.map(entry => entry.tag === 0x9003 ? { ...entry, tag: 0x9004 } : entry);
    expect(exifFacts(data).takenAt).toBeNull();
  });

  it("reads the camera's author", () => {
    expect(exifFacts(parsed(fixture("artist.jpg"))).artist).toBe("Jorgen Birkhaug");
  });

  it("trims padded or empty author fields", () => {
    const entry = (text: string) => ({ tag: 0x013b, type: 2, count: text.length, value: new Uint8Array([...text].map((char) => char.charCodeAt(0))) });
    const block = (text: string): ExifData => ({ littleEndian: true, ifd0: [entry(text)], exif: [], interop: [], gps: [] });
    const roundTrip = (text: string) => exifFacts(parseExif(rebuildExif(block(text), { keepGps: false, width: 1, height: 1 }))).artist;
    expect(roundTrip("Grzegorz Marsicki                   \0")).toBe("Grzegorz Marsicki");
    expect(roundTrip("\0".repeat(64))).toBeNull();
    expect(roundTrip("J\xf8rgen")).toBe("Jørgen");
  });

  it("survives a directory that points back at itself", () => {
    const block = new Uint8Array(8 + 2 + 12 + 4);
    const data = new DataView(block.buffer);
    block.set([0x49, 0x49]);
    data.setUint16(2, 42, true);
    data.setUint32(4, 8, true);
    data.setUint16(8, 1, true);
    data.setUint16(10, 0x8769, true);
    data.setUint16(12, 4, true);
    data.setUint32(14, 1, true);
    data.setUint32(18, 8, true);
    expect(parseExif(block)?.exif).toEqual([]);
  });

  it("turns EXIF times into wall-clock ISO strings", () => {
    expect(exifDateTime("2021:06:03 22:13:47")).toBe("2021-06-03T22:13:47");
    expect(exifDateTime("2021:02:29 22:13:47")).toBeNull();
    expect(exifDateTime("0000:00:00 00:00:00")).toBeNull();
    expect(exifDateTime("    :  :     :  :  ")).toBeNull();
  });
});

describe("rebuildExif", () => {
  it("keeps the camera's tags, sets Orientation 1 and the new size, and leaves out MakerNote, padding and layout tags", () => {
    for (const name of ["iphone-o6-gps.jpg", "canon-o8.jpg"]) {
      const before = parsed(fixture(name));
      const after = parseExif(rebuildExif(before, { keepGps: true, width: 2048, height: 1536 }))!;
      const tags = (data: ExifData) => [...data.ifd0, ...data.exif].map((entry) => entry.tag);
      expect(tags(after)).not.toContain(0x927c);
      expect(tags(after)).not.toContain(0xea1c);
      expect(tags(after)).not.toContain(0x0142);
      const make = (data: ExifData) => data.ifd0.find((entry) => entry.tag === 0x010f)?.value;
      expect(make(after)).toEqual(make(before));
      const facts = exifFacts(after);
      expect(facts.orientation).toBe(1);
      expect(facts.takenAt).toBe(exifFacts(before).takenAt);
      expect(facts.gps).toEqual(exifFacts(before).gps);
      const pixelX = after.exif.find((entry) => entry.tag === 0xa002)!;
      expect(new DataView(pixelX.value.buffer, pixelX.value.byteOffset).getUint32(0, after.littleEndian)).toBe(2048);
      // Exif and Interop pointers lead to the copied directories.
      expect(after.exif.length).toBeGreaterThan(10);
      if (before.interop.length > 0) expect(after.interop.map((entry) => entry.tag)).toEqual(before.interop.map((entry) => entry.tag));
    }
  });

  it("leaves out the GPS directory unless it is kept", () => {
    const before = parsed(fixture("iphone-o6-gps.jpg"));
    const after = parseExif(rebuildExif(before, { keepGps: false, width: 64, height: 48 }))!;
    expect(after.gps).toEqual([]);
    expect(after.ifd0.some((entry) => entry.tag === 0x8825)).toBe(false);
    expect(exifFacts(after).gps).toBeNull();
  });
});

describe("sanitizeJpeg", () => {
  const options = { keepExif: true, keepGps: false, maxBytes: 2_000_000, maxSide: 2560 };

  it("strips GPS and XMP when the position is not kept, and keeps the date taken", () => {
    const upload = asUploaded("iphone-o6-gps.jpg", true);
    expect(exifFacts(parsed(upload)).gps).not.toBeNull();
    const stored = sanitizeJpeg(upload, options);
    expect(stored.gpsKept).toBe(false);
    expect(stored.takenAt).toBe("2021-06-03T22:13:47");
    expect(exifFacts(parsed(stored.bytes)).gps).toBeNull();
    expect(parsed(stored.bytes).gps).toEqual([]);
    expect(contains(stored.bytes, "ns.adobe.com/xap")).toBe(false);
    expect(metadataIn(readJpeg(stored.bytes)!)).toEqual({ exif: true, other: false });
  });

  it("keeps GPS when chosen", () => {
    const stored = sanitizeJpeg(asUploaded("iphone-o6-gps.jpg", true), { ...options, keepGps: true });
    expect(stored.gpsKept).toBe(true);
    expect(exifFacts(parsed(stored.bytes)).gps?.lat).toBeCloseTo(59.4175, 3);
  });

  it("strips XMP and comments that a client left in, and GPS it was told to drop", () => {
    const original = readJpeg(fixture("iphone-o6-gps.jpg"))!;
    const upright = readJpeg(asUploaded("iphone-o6-gps.jpg", true))!.header.find((segment) => segment.marker === 0xe1)!;
    const comment = new Uint8Array([0xff, 0xfe, 0x00, 0x08, ...new TextEncoder().encode("59.41N")]);
    // The upright EXIF (GPS included) in place of the original's, the XMP segment left as it was, and a comment.
    const lying = new Uint8Array([
      0xff,
      0xd8,
      ...original.header.flatMap((segment) => [...(segment.marker === 0xe1 && segment.payload[0] === 0x45 ? upright.bytes : segment.bytes)]),
      ...comment,
      ...original.body,
    ]);
    expect(contains(lying, "ns.adobe.com/xap")).toBe(true);
    for (const keepGps of [true, false]) {
      const stored = sanitizeJpeg(lying, { ...options, keepGps });
      expect(contains(stored.bytes, "ns.adobe.com/xap")).toBe(false);
      expect(contains(stored.bytes, "59.41N")).toBe(false);
      expect(exifFacts(parsed(stored.bytes)).gps !== null).toBe(keepGps);
    }
  });

  it("drops every metadata block from a thumbnail", () => {
    const stored = sanitizeJpeg(asUploaded("artist.jpg", true), { ...options, keepExif: false });
    expect(metadataIn(readJpeg(stored.bytes)!)).toEqual({ exif: false, other: false });
    expect(stored.artist).toBe("Jorgen Birkhaug");
  });

  it("refuses sideways, oversized and broken files", () => {
    expect(() => sanitizeJpeg(fixture("iphone-o6-gps.jpg"), options)).toThrow(UploadRejected);
    expect(() => sanitizeJpeg(asUploaded("canon-o8.jpg", false), { ...options, maxBytes: 1000 })).toThrow(UploadRejected);
    expect(() => sanitizeJpeg(asUploaded("canon-o8.jpg", false), { ...options, maxSide: 32 })).toThrow(UploadRejected);
    expect(() => sanitizeJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), options)).toThrow(UploadRejected);
  });
});

describe("orientation", () => {
  it("swaps the sides for the quarter turns", () => {
    expect(orientedSize(6, 4032, 3024)).toEqual({ width: 3024, height: 4032 });
    expect(orientedSize(3, 4032, 3024)).toEqual({ width: 4032, height: 3024 });
  });

  it("draws upright only what the browser has not already turned", () => {
    const raw = { width: 4032, height: 3024 };
    // The browser turned it: the decoded picture is already portrait.
    expect(orientationToApply(6, raw, { width: 3024, height: 4032 }, true)).toBe(1);
    // The browser did not: turn it here.
    expect(orientationToApply(6, raw, { width: 4032, height: 3024 }, false)).toBe(6);
    // Half turns and mirrors keep the size; the browser's habit decides.
    expect(orientationToApply(3, raw, raw, true)).toBe(1);
    expect(orientationToApply(3, raw, raw, false)).toBe(3);
    expect(orientationToApply(1, raw, raw, false)).toBe(1);
    // A square picture cannot tell; the browser's habit decides.
    expect(orientationToApply(8, { width: 100, height: 100 }, { width: 100, height: 100 }, false)).toBe(8);
  });
});
