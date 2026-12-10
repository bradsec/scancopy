type DetectorConstructor = typeof import("barcode-detector/ponyfill").BarcodeDetector;
export type Detector = InstanceType<DetectorConstructor>;
export type Detection = Awaited<ReturnType<Detector["detect"]>>[number];

const formats = [
  "ean_13",
  "ean_8",
  "upc_a",
  "upc_e",
  "code_128",
  "code_39",
  "code_93",
  "itf",
  "codabar",
  "qr_code",
  "data_matrix",
  "pdf417",
  "aztec",
] as const;

export async function getDetector(): Promise<Detector> {
  const NativeDetector = (globalThis as typeof globalThis & {
    BarcodeDetector?: DetectorConstructor;
  }).BarcodeDetector;

  if (NativeDetector) {
    try {
      // Native only when it covers every format; a partial native set would
      // silently drop the rest, so anything less uses the ponyfill for all.
      const supported = await NativeDetector.getSupportedFormats();
      if (formats.every((format) => supported.includes(format))) {
        return new NativeDetector({ formats: [...formats] });
      }
    } catch {
      // A failing native implementation can still use the ponyfill.
    }
  }

  const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
    import("barcode-detector/ponyfill"),
    import("zxing-wasm/reader/zxing_reader.wasm?url"),
  ]);

  // fireImmediately loads the wasm now, so a failed download surfaces here
  // instead of on the first detect() call.
  await prepareZXingModule({
    fireImmediately: true,
    overrides: {
      locateFile: (path, prefix) => path.endsWith(".wasm") ? wasmUrl : prefix + path,
    },
  });

  return new BarcodeDetector({ formats: [...formats] });
}

// When several codes are in frame, the one nearest the frame centre wins.
export function pickClosestToCentre(
  detections: readonly Detection[],
  width: number,
  height: number,
): Detection | undefined {
  const cx = width / 2;
  const cy = height / 2;
  let best: Detection | undefined;
  let bestDistance = Infinity;
  for (const detection of detections) {
    if (!detection.rawValue) continue;
    const box = detection.boundingBox;
    const distance = Math.hypot(box.x + box.width / 2 - cx, box.y + box.height / 2 - cy);
    if (distance < bestDistance) {
      best = detection;
      bestDistance = distance;
    }
  }
  return best;
}

export function pickClosestInBand(
  detections: readonly Detection[],
  band: { x: number; y: number; width: number; height: number },
): Detection | undefined {
  const cx = band.x + band.width / 2;
  const cy = band.y + band.height / 2;
  let best: Detection | undefined;
  let bestDistance = Infinity;
  for (const detection of detections) {
    if (!detection.rawValue) continue;
    const box = detection.boundingBox;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    if (x < band.x || x > band.x + band.width || y < band.y || y > band.y + band.height) continue;
    const distance = Math.hypot(x - cx, y - cy);
    if (distance < bestDistance) {
      best = detection;
      bestDistance = distance;
    }
  }
  return best;
}
