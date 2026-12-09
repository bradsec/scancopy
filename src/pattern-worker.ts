import { findMatches, type OcrLine } from "./patterns.ts";

self.postMessage({ ready: true });
self.onmessage = (event: MessageEvent<{ source: string; lines: OcrLine[] }>) => {
  const { source, lines } = event.data;
  self.postMessage({ matches: findMatches({ kind: "custom", source }, lines) });
};
