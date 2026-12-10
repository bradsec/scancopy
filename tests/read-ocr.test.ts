import { test } from "node:test";
import assert from "node:assert/strict";
import { TextReader } from "../src/ocr.ts";
import type { Worker } from "tesseract.js";

const box = { x0: 1, y0: 2, x1: 11, y1: 12 };
const blocks = [{ bbox: box, paragraphs: [{ bbox: box, lines: [{ bbox: box, text: "Label", words: [{ text: "Label", confidence: 82, bbox: box }] }] }] }];

test("page and Text set their own PSM", async () => {
  const calls: unknown[] = [];
  const worker = {
    setParameters: async (parameters: unknown) => { calls.push(parameters); return {}; },
    recognize: async (_image: unknown, options: unknown, output: unknown) => { calls.push([options, output]); return { data: { blocks } }; },
  } as unknown as Worker;
  const reader = new TextReader(worker);
  const image = {} as HTMLCanvasElement;
  assert.deepEqual(await reader.readPage(image), blocks);
  assert.equal((await reader.read(image))[0].words[0].confidence, 82);
  assert.deepEqual(calls, [
    { tessedit_pageseg_mode: "3", preserve_interword_spaces: "0" }, [{}, { text: false, blocks: true }],
    { tessedit_pageseg_mode: "6", preserve_interword_spaces: "0" }, [{}, { text: false, blocks: true }],
  ]);
});

test("worker calls serialize", async () => {
  const calls: string[] = [];
  let release: (() => void) | undefined;
  const worker = {
    setParameters: async (parameters: { tessedit_pageseg_mode: string }) => { calls.push(parameters.tessedit_pageseg_mode); return {}; },
    recognize: async () => { calls.push("recognize"); if (!release) await new Promise<void>((resolve) => { release = resolve; }); return { data: { blocks } }; },
  } as unknown as Worker;
  const reader = new TextReader(worker);
  const image = {} as HTMLCanvasElement;
  const first = reader.readPage(image);
  const second = reader.read(image);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(calls, ["3", "recognize"]);
  release?.();
  await first;
  await second;
  assert.deepEqual(calls, ["3", "recognize", "6", "recognize"]);
});

test("failed page recognition leaves Text usable with PSM 6", async () => {
  const calls: string[] = [];
  let first = true;
  const worker = {
    setParameters: async (parameters: { tessedit_pageseg_mode: string }) => { calls.push(parameters.tessedit_pageseg_mode); return {}; },
    recognize: async () => { if (first) { first = false; throw Error("ocr failed"); } return { data: { blocks } }; },
  } as unknown as Worker;
  const reader = new TextReader(worker);
  await assert.rejects(reader.readPage({} as HTMLCanvasElement), /ocr failed/u);
  assert.equal((await reader.read({} as HTMLCanvasElement))[0].text, "Label");
  assert.deepEqual(calls, ["3", "6"]);
});
