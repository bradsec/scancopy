import { test } from "node:test";
import assert from "node:assert/strict";
import { grayscaleContrast } from "../src/ocr-preprocess.ts";

test("grayscale contrast stretches the darkest and lightest pixels", () => {
  const pixels = new Uint8ClampedArray([50, 50, 50, 255, 100, 100, 100, 255, 150, 150, 150, 255]);
  grayscaleContrast(pixels);
  assert.deepEqual([...pixels], [0, 0, 0, 255, 128, 128, 128, 255, 255, 255, 255, 255]);
});

test("flat color stays grayscale without dividing by zero", () => {
  const pixels = new Uint8ClampedArray([100, 100, 100, 255]);
  grayscaleContrast(pixels);
  assert.deepEqual([...pixels], [100, 100, 100, 255]);
});
