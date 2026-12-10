import { test } from "node:test";
import assert from "node:assert/strict";
import { cropReadStill, readGuideCrop } from "../src/read-crop.ts";

const media = { left: 0, top: 0, right: 200, bottom: 100 };
const video = { width: 200, height: 100 };

test("maps a guide through a wider preview into a 4:3 still", () => {
  assert.deepEqual(readGuideCrop({ left: 50, top: 25, right: 150, bottom: 75 }, media, { width: 400, height: 300 }, video), { x: 100, y: 100, width: 200, height: 100 });
});

test("clips guide to visible media and rejects empty or invalid geometry", () => {
  assert.deepEqual(readGuideCrop({ left: -20, top: 0, right: 100, bottom: 100 }, media, { width: 400, height: 200 }, video), { x: 0, y: 0, width: 200, height: 200 });
  assert.equal(readGuideCrop({ left: 250, top: 0, right: 300, bottom: 100 }, media, { width: 400, height: 200 }, video), null);
  assert.equal(readGuideCrop({ left: 0, top: 0, right: 200, bottom: 100 }, media, { width: 0, height: 200 }, video), null);
});

test("accounts for object-fit cover in the preview", () => {
  const crop = readGuideCrop({ left: 50, top: 0, right: 150, bottom: 100 }, { left: 0, top: 0, right: 200, bottom: 100 }, { width: 400, height: 400 }, { width: 100, height: 100 });
  assert.deepEqual(crop, { x: 100, y: 100, width: 200, height: 200 });
  assert.equal(readGuideCrop({ left: 50, top: -20, right: 150, bottom: 0 }, media, { width: 400, height: 400 }, { width: 100, height: 100 }), null);
});

test("crops and downscales long edge without upscaling", async () => {
  const calls: unknown[][] = [];
  (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage: (...args: unknown[]) => calls.push(args) }) }) };
  const source = { width: 4000, height: 3000 } as HTMLCanvasElement;
  const result = await cropReadStill(source, { x: 500, y: 250, width: 3000, height: 2000 });
  assert.equal(result.width, 2600);
  assert.equal(result.height, 1733);
  assert.deepEqual(calls[0].slice(1, 5), [500, 250, 3000, 2000]);
  const small = await cropReadStill(source, { x: 0, y: 0, width: 100, height: 80 });
  assert.deepEqual([small.width, small.height], [100, 80]);
});
