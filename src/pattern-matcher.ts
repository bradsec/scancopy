import type { OcrLine, TextMatch } from "./patterns.ts";

const MAX_OCR_TEXT = 4096;
const MATCH_BUDGET_MS = 50;

function cappedLines(lines: OcrLine[]): OcrLine[] {
  const capped: OcrLine[] = [];
  let remaining = MAX_OCR_TEXT;
  for (const line of lines) {
    const words = [];
    for (const word of line.words) {
      const size = word.text.length + (words.length ? 1 : 0);
      if (size > remaining) {
        if (words.length) capped.push({ words });
        return capped;
      }
      remaining -= size;
      words.push(word);
    }
    capped.push({ words });
    if (!remaining) break;
  }
  return capped;
}

export function matchCustomPattern(source: string, lines: OcrLine[]): Promise<TextMatch[]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./pattern-worker.ts", import.meta.url), { type: "module" });
    let timer: ReturnType<typeof setTimeout>;
    let settled = false;
    const finish = (result: TextMatch[] | Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      if (result instanceof Error) reject(result);
      else resolve(result);
    };
    timer = setTimeout(() => finish(new Error("Pattern worker failed to start")), 2000);
    worker.onerror = () => finish(new Error("Pattern worker failed"));
    worker.onmessage = (event: MessageEvent<{ ready?: boolean; matches?: TextMatch[] }>) => {
      if (event.data.ready) {
        clearTimeout(timer);
        timer = setTimeout(() => finish(new Error("Pattern too slow")), MATCH_BUDGET_MS);
        worker.postMessage({ source, lines: cappedLines(lines) });
      } else if (event.data.matches) {
        finish(event.data.matches);
      }
    };
  });
}
