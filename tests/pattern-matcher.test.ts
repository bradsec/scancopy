import { test } from "node:test";
import assert from "node:assert/strict";
import { matchCustomPattern } from "../src/pattern-matcher.ts";

test("custom patterns cap OCR text and terminate a stalled worker", async () => {
  const OriginalWorker = globalThis.Worker;
  const workers: FakeWorker[] = [];
  class FakeWorker {
    onmessage: ((event: MessageEvent) => void) | null = null;
    onerror: ((event: ErrorEvent) => void) | null = null;
    terminated = false;
    input: unknown;
    constructor() {
      workers.push(this);
      queueMicrotask(() => this.onmessage?.({ data: { ready: true } } as MessageEvent));
    }
    postMessage(input: unknown): void { this.input = input; }
    terminate(): void { this.terminated = true; }
  }
  globalThis.Worker = FakeWorker as unknown as typeof Worker;
  try {
    const words = Array.from({ length: 600 }, () => ({ text: "a".repeat(30) + "X", bbox: { x0: 0, y0: 0, x1: 1, y1: 1 } }));
    const lines = [{ words }];
    await assert.rejects(matchCustomPattern("^(a+)+$", lines), /pattern too slow/i);
    assert.equal(workers[0].terminated, true);
    const sent = workers[0].input as { lines: typeof lines };
    assert.ok(sent.lines.flatMap((item) => item.words).reduce((sum, word) => sum + word.text.length, 0) <= 4096);
    await assert.rejects(matchCustomPattern("^(a+)+$", lines), /pattern too slow/i);
    assert.equal(workers.length, 2);
  } finally {
    globalThis.Worker = OriginalWorker;
  }
});
