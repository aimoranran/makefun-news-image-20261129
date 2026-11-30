// News-image entry for make.fun (Node 22, standard library only).
//
// The poster lives in this repo as entry.png.b64: the PNG, base64-encoded as
// a single line of text, so the repository holds it without a binary file.
// (entry.png itself is not shipped; this file is the poster's only copy here.)
// This program decodes it and writes the PNG to the grader's output
// directory. Nothing is fetched, drawn or installed at run time, so both
// graded runs write exactly the same bytes.
//
// Local check (both runs must write the same bytes):
//   mkdir -p out1 out2
//   MAKEFUN_OUTPUT_DIR=out1 node main.ts && MAKEFUN_OUTPUT_DIR=out2 node main.ts
//   cmp out1/entry.png out2/entry.png

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const POSTER_B64 = new URL("./entry.png.b64", import.meta.url);

// One line of base64; trim the trailing newline the file ends with.
const png = Buffer.from(readFileSync(POSTER_B64, "utf8").trim(), "base64");
writeFileSync(join(OUT_DIR, "entry.png"), png);

// The gate's limits, checked locally so a too-big or malformed poster shows
// up here instead of at submission. This only prints; the gate itself decides.
for (const line of gateProblems("entry.png", png)) console.error(line);

/**
 * One line per gate limit the picture breaks: over the byte cap, over
 * 1024x1024, or not a PNG/JPEG whose size can be read. Empty when the
 * picture is within the limits. Looks at most at the first 4 MiB.
 */
function gateProblems(name: string, png: Buffer): string[] {
  const maxBytes = 1048576;
  const maxSide = 1024;
  const fmt = (v: number): string => v.toLocaleString("en-US");

  const bytes = png.length;
  const head = png.subarray(0, Math.min(bytes, 4 * 1024 * 1024));
  const size = readPictureSize(head);
  const problems: string[] = [];
  if (bytes > maxBytes) {
    problems.push(`picture cap: ${name} is ${fmt(bytes)} bytes (max ${fmt(maxBytes)})`);
  }
  if (size === null) {
    problems.push(`picture: ${name} is neither a PNG nor a JPEG whose size can be read`);
  } else if (size.width > maxSide || size.height > maxSide) {
    problems.push(`picture cap: ${name} is ${size.width}x${size.height} pixels (max ${maxSide}x${maxSide})`);
  } else if (size.width < 1 || size.height < 1) {
    problems.push(`picture cap: ${name} is ${size.width}x${size.height} pixels (min 1x1)`);
  }
  if (problems.length === 0) return [];
  const facts =
    size === null
      ? `${fmt(bytes)} bytes`
      : `${fmt(bytes)} bytes, ${size.width}x${size.height} pixels`;
  return [
    `main.ts: wrote ${name} (${facts}), but the gate refuses it (${problems.length} reason${problems.length === 1 ? "" : "s"}):`,
    ...problems.map((line) => `  ${line}`),
  ];
}

/** Width and height from a PNG IHDR or a JPEG frame header, else null. */
function readPictureSize(b: Uint8Array): { width: number; height: number } | null {
  const u16 = (at: number): number => (b[at]! << 8) | b[at + 1]!;
  const u32 = (at: number): number =>
    ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;

  const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (
    b.length >= 24 &&
    pngMagic.every((v, i) => b[i] === v) &&
    String.fromCharCode(...b.subarray(12, 16)) === "IHDR"
  ) {
    return { width: u32(16), height: u32(20) };
  }
  if (b.length < 3 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;

  // JPEG: walk the segments to the first frame header (SOF0-SOF15,
  // skipping DHT, JPG and DAC markers).
  let at = 2;
  while (at + 9 <= b.length && b[at] === 0xff) {
    const m = b[at + 1]!;
    if (m === 0xff) at += 1;
    else if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) at += 2;
    else if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      return { width: u16(at + 7), height: u16(at + 5) };
    } else if (m === 0xd9 || m === 0xda) return null;
    else at += 2 + u16(at + 2);
  }
  return null;
}
