import { test } from "node:test";
import assert from "node:assert/strict";
import { buildReadDocument, structurePage, type OcrBlock, type ReadWord } from "../src/read-structure.ts";

const box = (x0: number, y0: number, x1 = x0 + 20, y1 = y0 + 10) => ({ x0, y0, x1, y1 });
const line = (text: string, y: number, confidence = 90, x = 0) => ({
  text, bbox: box(x, y, x + 120, y + 10),
  words: text.split(" ").map((word, i): ReadWord => ({ text: word, confidence, bbox: box(x + i * 22, y) })),
});
const block = (...lines: ReturnType<typeof line>[]): OcrBlock => ({ bbox: lines[0]?.bbox ?? box(0, 0), paragraphs: [{ lines, bbox: lines[0]?.bbox ?? box(0, 0) }] });

test("joins wrapped lines and lowercase hyphens", () => {
  const part = structurePage([block(line("Keep fro-", 0), line("zen until ready.", 12))]);
  assert.equal(part.blocks[0].kind, "paragraph");
  assert.equal(part.blocks[0].text, "Keep frozen until ready.");
});

test("recognizes heading and preserves printed step order and continuation", () => {
  const part = structurePage([block(line("DIRECTIONS", 0), line("1. Mix flour", 15), line("and water", 27), line("2. Stir", 40), line("2. Bake", 53), line("4. Serve", 66))]);
  assert.equal(part.blocks[0].kind, "heading");
  assert.equal(part.blocks[1].kind, "steps");
  if (part.blocks[1].kind !== "steps") return;
  assert.deepEqual(part.blocks[1].steps.map((step) => step.number), [1, 2, 2, 4]);
  assert.equal(part.blocks[1].steps[0].text, "Mix flour and water");
  assert.equal(part.blocks[1].checkOrder, true);
});

test("keeps uncertain words and source boxes; mostly uncertain line is unreadable", () => {
  const clear = line("Read <script>", 0);
  clear.words[1].confidence = 35;
  const part = structurePage([block(clear, line("bad noise", 15, 30))]);
  assert.equal(part.blocks[0].kind, "paragraph");
  if (part.blocks[0].kind !== "paragraph") return;
  assert.equal(part.blocks[0].text, "Read <script>");
  assert.deepEqual(part.blocks[0].words[1].bbox, clear.words[1].bbox);
  assert.equal(part.blocks[0].words[1].unclear, true);
  assert.equal(part.blocks[1].kind, "unreadable");
});

test("keeps column order when blocks arrive interleaved", () => {
  const part = structurePage([block(line("Left one", 0, 90, 0)), block(line("Right one", 0, 90, 200)), block(line("Left two", 20, 90, 0)), block(line("Right two", 20, 90, 200))]);
  assert.deepEqual(part.blocks.map((entry) => entry.text), ["Left one", "Left two", "Right one", "Right two"]);
});

test("document counts the words marked unclear across blocks and steps", () => {
  const unclearLine = line("Read 509 now", 0);
  unclearLine.words[1].confidence = 30;
  const part = structurePage([block(unclearLine, line("bad noise", 15, 30))]);
  const steps = { kind: "steps" as const, text: "", checkOrder: false, steps: [{ number: 1, text: "Shake", words: [{ text: "Shake", confidence: 20, bbox: box(0, 0), unclear: true }] }] };
  const document = buildReadDocument([part, { number: 2, blocks: [steps] }]);
  assert.equal(document.unclearWords, 4);
  assert.deepEqual(Object.keys(document).sort(), ["parts", "unclearWords"]);
});
