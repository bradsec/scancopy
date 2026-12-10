import type { OcrBlock } from "./read-structure.ts";

export type FrameHint = "blur" | "glare" | "dark" | "ready";
export type ReadGate = "none" | "small" | "unclear" | "ok";

// Thresholds from the 26 iPhone photos in samplephotos/ (guide-sized centre
// crop, 320 px long edge) and synthetic degradations of them; see the T10
// section of docs/product-interface/34-read-build-logic.md. Retune only from
// device frames.
// Sharp photos scored 0.134 or more; a 1 px Gaussian blur at 320 px scored
// 0.109 or less. 0.1 leaves all 26 sharp frames alone and misses 1 of 26
// blurred ones.
const BLUR_RATIO = 0.1;
// Photos had at most 1.6% of pixels at luma 250 or more.
const GLARE_SHARE = 0.03;
const CLIPPED = 250;
// The brightest 1% of a photo was never under luma 173; at a quarter exposure
// it fell to 43 to 59. A high percentile, not the mean, so white print on a
// black label is not called dark.
const DARK_P99 = 100;
// Below this luma variance the frame holds no detail to judge for blur.
const FLAT_VARIANCE = 16;
// Median word box height on 2000 px photos that read was 18 px or more; on
// 40% copies most fell to 8 to 12 px.
const SMALL_WORD_HEIGHT = 14;
const UNCLEAR_CONFIDENCE = 60;

// Judges a downscaled live frame (RGBA, as from getImageData). Dark is checked
// first because blur cannot be measured on an underexposed frame.
export function assessFrame(pixels: Uint8ClampedArray, width: number, height: number): FrameHint {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 3 || height < 3 || pixels.length !== width * height * 4) {
    throw new RangeError("Frame size does not match its pixels");
  }
  const count = width * height;
  const luma = new Float32Array(count);
  const histogram = new Uint32Array(256);
  let sum = 0;
  let sumSquares = 0;
  for (let i = 0; i < count; i++) {
    const value = 0.299 * pixels[i * 4] + 0.587 * pixels[i * 4 + 1] + 0.114 * pixels[i * 4 + 2];
    luma[i] = value;
    histogram[Math.min(255, Math.round(value))]++;
    sum += value;
    sumSquares += value * value;
  }
  let seen = 0;
  let p99 = 255;
  for (let level = 0; level < 256; level++) {
    seen += histogram[level];
    if (seen >= count * 0.99) { p99 = level; break; }
  }
  if (p99 < DARK_P99) return "dark";

  const mean = sum / count;
  const variance = sumSquares / count - mean * mean;
  if (variance >= FLAT_VARIANCE) {
    let lapSum = 0;
    let lapSquares = 0;
    let lapCount = 0;
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        const lap = luma[i - 1] + luma[i + 1] + luma[i - width] + luma[i + width] - 4 * luma[i];
        lapSum += lap;
        lapSquares += lap * lap;
        lapCount++;
      }
    }
    const lapMean = lapSum / lapCount;
    // Laplacian variance relative to contrast, so a pale label is not blur.
    if ((lapSquares / lapCount - lapMean * lapMean) / variance < BLUR_RATIO) return "blur";
  }

  let clipped = 0;
  for (let level = CLIPPED; level < 256; level++) clipped += histogram[level];
  return clipped / count > GLARE_SHARE ? "glare" : "ready";
}

// Decides whether an OCR result is worth showing, and if not, why.
export function assessRead(blocks: readonly OcrBlock[]): ReadGate {
  const words = blocks.flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines.flatMap((line) => line.words)))
    .filter((word) => word.text.trim());
  if (!words.length) return "none";
  const heights = words.map((word) => word.bbox.y1 - word.bbox.y0).sort((a, b) => a - b);
  if (heights[Math.floor(heights.length / 2)] < SMALL_WORD_HEIGHT) return "small";
  const unclear = words.filter((word) => word.confidence < UNCLEAR_CONFIDENCE).length;
  return unclear > words.length / 2 ? "unclear" : "ok";
}
