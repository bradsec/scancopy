export function grayscaleContrast(pixels: Uint8ClampedArray): void {
  let low = 255;
  let high = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const gray = Math.round(0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]);
    pixels[i] = pixels[i + 1] = pixels[i + 2] = gray;
    low = Math.min(low, gray);
    high = Math.max(high, gray);
  }
  if (high === low) return;
  for (let i = 0; i < pixels.length; i += 4) {
    const value = Math.round((pixels[i] - low) * 255 / (high - low));
    pixels[i] = pixels[i + 1] = pixels[i + 2] = value;
  }
}
