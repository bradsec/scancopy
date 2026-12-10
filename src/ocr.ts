import type { Worker as TesseractWorker } from "tesseract.js";
import type { OcrLine } from "./patterns.ts";
import type { Bbox, OcrBlock } from "./read-structure.ts";

// The loader reports progress per stage, in this order, each from 0 to 1.
// The overall fraction counts finished stages plus the current stage's own
// value; it reflects reported milestones, not bytes downloaded.
const STAGES = [
  "loading tesseract core",
  "initializing tesseract",
  "loading language traineddata",
  "initializing api",
];

// Page segmentation mode 6: one uniform block of text, which fits the
// line-shaped crop and keeps words grouped into lines for custom patterns.
const PSM_SINGLE_BLOCK = "6";
const OEM_LSTM_ONLY = 1;

// Lazily created tesseract.js worker. Every file comes from this site: the
// paths match the ocr-assets plugin in vite.config.ts.
export class TextReader {
  #worker: TesseractWorker | null = null;
  #loading: Promise<void> | null = null;
  #pending: Promise<void> = Promise.resolve();

  constructor(worker?: TesseractWorker) {
    this.#worker = worker ?? null;
  }

  get ready(): boolean {
    return this.#worker !== null;
  }

  load(onProgress: (fraction: number) => void): Promise<void> {
    this.#loading ??= this.#create(onProgress).catch((error: unknown) => {
      this.#loading = null;
      throw error;
    });
    return this.#loading;
  }

  async reset(): Promise<void> {
    const worker = this.#worker;
    this.#worker = null;
    this.#loading = null;
    await this.#pending;
    await worker?.terminate();
  }

  async #create(onProgress: (fraction: number) => void): Promise<void> {
    const { createWorker } = await import("tesseract.js");
    const base = (path: string) => new URL(path, document.baseURI).href;
    let rejectLoad: (reason: unknown) => void = () => undefined;
    // tesseract.js only rejects createWorker when the core fails; a failed
    // language download goes to errorHandler instead, so race the two.
    const failed = new Promise<never>((_, reject) => {
      rejectLoad = reject;
    });
    let loaded = false;
    // tesseract.js creates its Worker before returning a promise and does not
    // expose it when language loading rejects, so retain the native handle.
    const NativeWorker = window.Worker;
    const spawned: Worker[] = [];
    window.Worker = class extends NativeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        spawned.push(this);
      }
    };
    let pending: Promise<TesseractWorker>;
    try {
      pending = createWorker("eng", OEM_LSTM_ONLY, {
        workerPath: base("ocr/worker.min.js"),
        corePath: base("ocr/core/"),
        langPath: base("ocr/lang"),
        // A blob: worker would need worker-src blob: in the CSP.
        workerBlobURL: false,
        logger: (message) => {
          if (loaded) return;
          const stage = STAGES.indexOf(message.status);
          if (stage < 0 || typeof message.progress !== "number") return;
          onProgress(Math.min(1, (stage + message.progress) / STAGES.length));
        },
        errorHandler: (error) => {
          // Recognition errors also arrive here; recognize() rejects those.
          if (!loaded) rejectLoad(error);
        },
      });
    } finally {
      window.Worker = NativeWorker;
    }
    try {
      const worker = await Promise.race([pending, failed]);
      loaded = true;
      await worker.setParameters({
      tessedit_pageseg_mode: PSM_SINGLE_BLOCK as never,
      user_defined_dpi: "300",
      // Tesseract writes notes such as "Line cannot be recognized" to stderr,
      // which the browser shows as console errors on frames without text.
      debug_file: "/dev/null",
      });
      this.#worker = worker;
    } catch (error) {
      spawned[0]?.terminate();
      throw error;
    }
  }

  async read(image: HTMLCanvasElement): Promise<OcrLine[]> {
    const data = await this.#recognize(image, PSM_SINGLE_BLOCK);
    const lines: OcrLine[] = [];
    for (const block of data.blocks ?? []) {
      for (const paragraph of block.paragraphs) {
        for (const line of paragraph.lines) {
          lines.push({
            text: line.text,
            words: line.words.map((word) => ({
              text: word.text,
              bbox: word.bbox,
              confidence: word.confidence,
              symbols: word.symbols?.map((symbol) => symbol.confidence),
            })),
          });
        }
      }
    }
    return lines;
  }

  async readPage(image: HTMLCanvasElement, mode: "page" | "table", rectangle?: Bbox): Promise<readonly OcrBlock[]> {
    if (rectangle && (!Number.isFinite(rectangle.x0) || !Number.isFinite(rectangle.y0) || rectangle.x1 <= rectangle.x0 || rectangle.y1 <= rectangle.y0)) throw new Error("Invalid OCR rectangle");
    const data = await this.#recognize(image, mode === "page" ? "3" : "4", rectangle);
    return (data.blocks ?? []) as OcrBlock[];
  }

  #recognize(image: HTMLCanvasElement, psm: string, rectangle?: Bbox): Promise<Awaited<ReturnType<TesseractWorker["recognize"]>>["data"]> {
    const worker = this.#worker;
    if (!worker) return Promise.reject(new Error("Text reader not loaded"));
    const run = this.#pending.then(async () => {
      await worker.setParameters({ tessedit_pageseg_mode: psm as never, preserve_interword_spaces: psm === "4" ? "1" : "0" });
      const options = rectangle ? { rectangle: { left: rectangle.x0, top: rectangle.y0, width: rectangle.x1 - rectangle.x0, height: rectangle.y1 - rectangle.y0 } } : {};
      return (await worker.recognize(image, options, { text: false, blocks: true })).data;
    });
    this.#pending = run.then(() => undefined, () => undefined);
    return run;
  }
}
