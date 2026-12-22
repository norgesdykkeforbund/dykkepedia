import { exifFacts, parseExif, rebuildExif, withCaptureDate } from "@/lib/upload/exif";
import { describe, expect, it } from "vitest";
import { exifDateTaken, parseExifDate } from "@/lib/exif";

/** A TIFF structure with IFD0 → Exif IFD → DateTimeOriginal, in either byte order. */
function tiff(date: string, little: boolean): number[] {
  const bytes: number[] = [];
  const u16 = (value: number) => (little ? [value & 0xff, value >> 8] : [value >> 8, value & 0xff]);
  const u32 = (value: number) => {
    const big = [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
    return little ? big.reverse() : big;
  };
  const text = [...date].map((char) => char.charCodeAt(0)).concat(0);
  // Header (8) | IFD0: count, one entry, next (2 + 12 + 4) | Exif IFD: same (18) | text
  const ifd0 = 8;
  const exifIfd = ifd0 + 18;
  const textAt = exifIfd + 18;
  bytes.push(...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(ifd0));
  bytes.push(...u16(1), ...u16(0x8769), ...u16(4), ...u32(1), ...u32(exifIfd), ...u32(0));
  bytes.push(...u16(1), ...u16(0x9003), ...u16(2), ...u32(text.length), ...u32(textAt), ...u32(0));
  bytes.push(...text);
  return bytes;
}

function segment(marker: number, body: number[]): number[] {
  const length = body.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...body];
}

const ascii = (value: string) => [...value].map((char) => char.charCodeAt(0));
const JFIF = segment(0xe0, [...ascii("JFIF"), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
const SCAN = [...segment(0xda, [1, 2, 3]), 0x12, 0x34, 0xff, 0xd9];

function jpeg(...segments: number[][]): Uint8Array {
  return new Uint8Array([0xff, 0xd8, ...segments.flat(), ...SCAN]);
}

function png(chunks: Array<[string, number[]]>): Uint8Array {
  const bytes = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (const [type, data] of chunks) {
    const n = data.length;
    bytes.push((n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff, ...ascii(type), ...data, 0, 0, 0, 0);
  }
  return new Uint8Array(bytes);
}

describe("exifDateTaken", () => {
  it("reads DateTimeOriginal from a JPEG in either byte order", () => {
    for (const little of [true, false]) {
      const file = jpeg(JFIF, segment(0xe1, [...ascii("Exif"), 0, 0, ...tiff("2008:08:09 17:04:24", little)]));
      expect(exifDateTaken(file)).toBe("2008-08-09T17:04:24");
    }
  });

  it("finds the Exif segment behind other segments", () => {
    const xmpFirst = segment(0xe1, [...ascii("http://ns.adobe.com/xap/1.0/"), 0, ...ascii("<x:xmpmeta/>")]);
    const file = jpeg(JFIF, xmpFirst, segment(0xed, ascii("Photoshop 3.0")), segment(0xe1, [...ascii("Exif"), 0, 0, ...tiff("2019:03:11 12:18:23", false)]));
    expect(exifDateTaken(file)).toBe("2019-03-11T12:18:23");
  });

  it("falls back to the XMP packet, keeping the camera's local time", () => {
    const attribute = `<rdf:Description exif:DateTimeOriginal="2013-05-12T09:58:08+02:00" photoshop:DateCreated="2013-05-12"/>`;
    expect(exifDateTaken(jpeg(JFIF, segment(0xe1, [...ascii("http://ns.adobe.com/xap/1.0/"), 0, ...ascii(attribute)])))).toBe("2013-05-12T09:58:08");
    const element = `<rdf:Description><photoshop:DateCreated>2016-05-13T11:44:13.60</photoshop:DateCreated></rdf:Description>`;
    expect(exifDateTaken(jpeg(segment(0xe1, [...ascii("http://ns.adobe.com/xap/1.0/"), 0, ...ascii(element)])))).toBe("2016-05-13T11:44:13");
  });

  it("carries only the original date through JPEG conversion of XMP and PNG uploads", () => {
    const xmp = '<rdf:Description exif:DateTimeOriginal="2020-01-10T13:57:56+02:00" private="secret"/>';
    for (const bytes of [
      jpeg(segment(0xe1, [...ascii("http://ns.adobe.com/xap/1.0/"), 0, ...ascii(xmp)])),
      png([["eXIf", tiff("2020:01:10 13:57:56", false)]]),
    ]) {
      const data = withCaptureDate(null, bytes)!;
      const stored = rebuildExif(data, { keepGps: false, width: 64, height: 48 });
      expect(exifFacts(parseExif(stored)).takenAt).toBe("2020-01-10T13:57:56");
      expect(new TextDecoder().decode(stored)).not.toContain("secret");
    }
  });

  it("reads a PNG's eXIf chunk", () => {
    const file = png([
      ["IHDR", [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]],
      ["eXIf", tiff("2020:01:10 13:57:56", false)],
      ["IDAT", [0]],
      ["IEND", []],
    ]);
    expect(exifDateTaken(file)).toBe("2020-01-10T13:57:56");
  });

  it("gives null for files without a date, unset camera clocks and damaged or cut-off files", () => {
    expect(exifDateTaken(jpeg(JFIF))).toBeNull();
    expect(exifDateTaken(jpeg(segment(0xe1, [...ascii("Exif"), 0, 0, ...tiff("0000:00:00 00:00:00", true)])))).toBeNull();
    expect(exifDateTaken(png([["IHDR", [0, 0, 0, 1]], ["IDAT", [0]]]))).toBeNull();
    expect(exifDateTaken(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0]))).toBeNull();
    expect(exifDateTaken(new Uint8Array([]))).toBeNull();
    const whole = jpeg(segment(0xe1, [...ascii("Exif"), 0, 0, ...tiff("2008:08:09 17:04:24", true)]));
    for (let cut = 0; cut < whole.length; cut += 1) {
      const result = exifDateTaken(whole.slice(0, cut));
      expect(result === null || result === "2008-08-09T17:04:24").toBe(true);
    }
  });
});

describe("parseExifDate", () => {
  it("accepts the forms cameras write", () => {
    expect(parseExifDate("2008:08:09 17:04:24")).toBe("2008-08-09T17:04:24");
    expect(parseExifDate("2011: 3:13 12:36:54")).toBe("2011-03-13T12:36:54");
    expect(parseExifDate("2016-05-13T11:44:13.60")).toBe("2016-05-13T11:44:13");
    expect(parseExifDate("2013-05-12")).toBe("2013-05-12");
  });

  it("rejects what is not a date", () => {
    for (const raw of ["0000:00:00 00:00:00", "    :  :     :  :  ", "2010:13:01 10:00:00", "2010:02:30 10:00:00", "", "unknown"]) {
      expect(parseExifDate(raw)).toBeNull();
    }
  });
});
