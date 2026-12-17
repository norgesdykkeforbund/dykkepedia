import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { exifFacts, parseExif } from "@/lib/upload/exif";
import { exifBlock, metadataIn, readJpeg } from "@/lib/upload/jpeg";
import { pictureKind, stripMetadata } from "@/lib/upload/strip-metadata";

const fixture = (name: string) => new Uint8Array(fs.readFileSync(path.join(__dirname, "fixtures", name)));
const text = (bytes: Uint8Array) => Buffer.from(bytes).toString("latin1");

function chunk(type: string, data: number[]) {
  const length = [0, 0, 0, data.length];
  return [...length, ...Buffer.from(type, "latin1"), ...data, 0, 0, 0, 0];
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const png = (...chunks: number[][]) => new Uint8Array([...PNG_SIGNATURE, ...chunks.flat()]);
const IHDR = chunk("IHDR", [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
const IDAT = chunk("IDAT", [1, 2, 3]);
const IEND = chunk("IEND", []);

/** A 1×1 GIF89a with a global colour table, `extensions` before the image, then the trailer. */
function gif(...extensions: number[][]) {
  const header = [...Buffer.from("GIF89a", "latin1"), 1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 0xff, 0xff, 0xff];
  const image = [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x4c, 0x01, 0];
  return new Uint8Array([...header, ...extensions.flat(), ...image, 0x3b]);
}
const comment = (words: string) => [0x21, 0xfe, words.length, ...Buffer.from(words, "latin1"), 0];
const looping = [0x21, 0xff, 11, ...Buffer.from("NETSCAPE2.0", "latin1"), 3, 1, 0, 0, 0];

describe("stripMetadata", () => {
  it("keeps a JPEG's pixels and colour, and nothing about the photographer", () => {
    const original = fixture("artist.jpg");
    expect(exifFacts(parseExif(exifBlock(readJpeg(original)!)!)).artist).toBe("Jorgen Birkhaug");
    const stripped = stripMetadata(original)!;
    const file = readJpeg(stripped)!;
    expect(metadataIn(file)).toEqual({ exif: false, other: false });
    expect(file.body).toEqual(readJpeg(original)!.body);
    expect(text(stripped)).not.toContain("Birkhaug");
  });

  it("keeps only the orientation of a turned JPEG, without its position", () => {
    const original = fixture("iphone-o6-gps.jpg");
    expect(exifFacts(parseExif(exifBlock(readJpeg(original)!)!)).gps).not.toBeNull();
    const file = readJpeg(stripMetadata(original)!)!;
    const facts = exifFacts(parseExif(exifBlock(file)!));
    expect(facts).toEqual({ orientation: 6, takenAt: null, artist: null, gps: null });
    expect(metadataIn(file).other).toBe(false);
  });

  it("drops a PNG's text, EXIF and time chunks", () => {
    const stripped = stripMetadata(png(IHDR, chunk("tEXt", [...Buffer.from("Author\0Ola", "latin1")]), chunk("tIME", [7, 0xd0, 1, 1, 0, 0, 0]), IDAT, IEND))!;
    expect(stripped).toEqual(png(IHDR, IDAT, IEND));
  });

  it("drops a GIF's comments and keeps its looping", () => {
    expect(stripMetadata(gif(comment("ola@example.com"), looping))).toEqual(gif(looping));
  });

  it("leaves out what it can't read", () => {
    expect(stripMetadata(png(IHDR, IDAT))).toBeNull();
    expect(stripMetadata(gif(comment("x")).subarray(0, 30))).toBeNull();
    expect(stripMetadata(new Uint8Array(Buffer.from("<svg/>")))).toBeNull();
    expect(pictureKind(new Uint8Array(Buffer.from("%PDF-1.4")))).toBeNull();
  });
});
