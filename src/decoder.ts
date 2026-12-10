import { ALL_FORMATS, type CodeFormat } from "./code-type.ts";

type DetectorConstructor = typeof import("barcode-detector/ponyfill").BarcodeDetector;
export type Detector = InstanceType<DetectorConstructor>;
export type Detection = Awaited<ReturnType<Detector["detect"]>>[number];

export type DetectorFactory = (formats: readonly CodeFormat[]) => Detector;

// Resolves once a decoder is ready; each format set then gets its own
// detector from the factory. Building one is cheap on both paths: the
// ponyfill shares one loaded wasm module and only stores the format list.
export async function getDetectorFactory(): Promise<DetectorFactory> {
  const NativeDetector = (globalThis as typeof globalThis & {
    BarcodeDetector?: DetectorConstructor;
  }).BarcodeDetector;

  if (NativeDetector) {
    try {
      // Native only when it covers every format; a partial native set would
      // silently drop the rest, so anything less uses the ponyfill for all.
      const supported = await NativeDetector.getSupportedFormats();
      if (ALL_FORMATS.every((format) => supported.includes(format))) {
        return (formats) => new NativeDetector({ formats: [...formats] });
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

  return (formats) => new BarcodeDetector({ formats: [...formats] });
}
