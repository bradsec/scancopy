import { test } from "node:test";
import assert from "node:assert/strict";
import { assessFrame, assessRead } from "../src/read-quality.ts";
import type { OcrBlock, ReadWord } from "../src/read-structure.ts";

const WIDTH = 320;
const HEIGHT = 200;

// A grey page with dark strokes laid out like lines of print.
function page(paper = 225, ink = 30): number[] {
  const luma: number[] = [];
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const inLine = y % 20 >= 6 && y % 20 < 14 && x >= 16 && x < WIDTH - 16;
      // Pseudo-random vertical strokes, like letters of varied width.
      const stroke = inLine && ((x * 2654435761 + Math.floor(y / 20) * 40503) >>> 0) % 7 < 2;
      luma.push(stroke ? ink : paper);
    }
  }
  return luma;
}

function blur(luma: number[], radius: number): number[] {
  let current = luma;
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const next: number[] = [];
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        let sum = 0;
        let count = 0;
        for (let d = -radius; d <= radius; d++) {
          const sx = x + d * dx;
          const sy = y + d * dy;
          if (sx < 0 || sy < 0 || sx >= WIDTH || sy >= HEIGHT) continue;
          sum += current[sy * WIDTH + sx];
          count++;
        }
        next.push(sum / count);
      }
    }
    current = next;
  }
  return current;
}

function rgba(luma: number[]): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  luma.forEach((value, i) => pixels.set([value, value, value, 255], i * 4));
  return pixels;
}

function withPatch(luma: number[], share: number, value: number): number[] {
  const side = Math.round(Math.sqrt(WIDTH * HEIGHT * share));
  return luma.map((v, i) => (i % WIDTH < side && Math.floor(i / WIDTH) < side ? value : v));
}

test("a sharp, well lit page is ready", () => {
  assert.equal(assessFrame(rgba(page()), WIDTH, HEIGHT), "ready");
});

test("a defocused page asks to hold steady", () => {
  // Three box passes approximate a Gaussian defocus.
  assert.equal(assessFrame(rgba(blur(blur(blur(page(), 2), 2), 2)), WIDTH, HEIGHT), "blur");
});

test("a large clipped highlight is glare", () => {
  assert.equal(assessFrame(rgba(withPatch(page(), 0.08, 255)), WIDTH, HEIGHT), "glare");
});

test("a small specular highlight is not glare", () => {
  assert.equal(assessFrame(rgba(withPatch(page(), 0.01, 255)), WIDTH, HEIGHT), "ready");
});

test("an underexposed page is dark, not blur", () => {
  assert.equal(assessFrame(rgba(page().map((v) => v * 0.2)), WIDTH, HEIGHT), "dark");
});

test("white print on a black label is not dark", () => {
  assert.equal(assessFrame(rgba(page(20, 235)), WIDTH, HEIGHT), "ready");
});

test("a frame with nothing on it has no blur to report", () => {
  assert.equal(assessFrame(rgba(new Array(WIDTH * HEIGHT).fill(200)), WIDTH, HEIGHT), "ready");
});

test("rejects pixel data that does not match the size", () => {
  assert.throws(() => assessFrame(new Uint8ClampedArray(16), WIDTH, HEIGHT), RangeError);
  assert.throws(() => assessFrame(new Uint8ClampedArray(0), 0, 0), RangeError);
});

const word = (text: string, height: number, confidence: number): ReadWord => ({ text, confidence, bbox: { x0: 0, y0: 0, x1: 40, y1: height } });
const blocks = (words: ReadWord[]): OcrBlock[] => [{
  bbox: { x0: 0, y0: 0, x1: 400, y1: 400 },
  paragraphs: [{ bbox: { x0: 0, y0: 0, x1: 400, y1: 400 }, lines: [{ text: words.map((w) => w.text).join(" "), words, bbox: { x0: 0, y0: 0, x1: 400, y1: 40 } }] }],
}];
const many = (count: number, height: number, confidence: number) => Array.from({ length: count }, (_, i) => word(`w${i}`, height, confidence));

test("no blocks or only blank words means no text", () => {
  assert.equal(assessRead([]), "none");
  assert.equal(assessRead(blocks([word(" ", 30, 90)])), "none");
});

test("a small median word height is too small, even when confident", () => {
  assert.equal(assessRead(blocks(many(10, 12, 90))), "small");
});

test("a majority of low-confidence words is unclear", () => {
  assert.equal(assessRead(blocks([...many(6, 30, 40), ...many(4, 30, 90)])), "unclear");
});

test("half low-confidence words is not a majority", () => {
  assert.equal(assessRead(blocks([...many(5, 30, 40), ...many(5, 30, 90)])), "ok");
});

test("small text outranks unclear words", () => {
  assert.equal(assessRead(blocks(many(10, 10, 30))), "small");
});

test("clear text of a readable size is ok", () => {
  assert.equal(assessRead(blocks(many(8, 22, 85))), "ok");
});
