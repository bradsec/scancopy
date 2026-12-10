import { test } from "node:test";
import assert from "node:assert/strict";
import { buildReadDocument, pageLines, structurePage, type OcrBlock, type ReadWord } from "../src/read-structure.ts";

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

const texts = (blocks: OcrBlock[]) => structurePage(blocks, 2, ["Old one", "A", "B", "C", "D", "E"]).blocks.map((b) => b.text);

test("a new part drops leading lines that repeat the previous part's last five", () => {
  const part = structurePage([block(line("D", 0), line("E", 30), line("Fresh text here.", 60))], 2, ["Old one", "A", "B", "C", "D", "E"]);
  assert.equal(part.number, 2);
  assert.deepEqual(part.blocks.map((b) => b.text), ["Fresh text here."]);
});

test("only the join is trimmed: exact repeats later in the part and older lines stay", () => {
  assert.deepEqual(texts([block(line("Old one", 0), line("New", 30), line("A", 60))]), ["Old one", "New", "A"]);
  assert.deepEqual(texts([block(line("d", 0), line("New", 30))]), ["d", "New"]);
});

test("a part that only repeats the previous tail is kept whole", () => {
  assert.deepEqual(texts([block(line("D", 0), line("E", 30))]), ["D", "E"]);
});

test("page lines follow reading order and skip blank lines", () => {
  assert.deepEqual(pageLines([block(line("First", 0), line(" ", 30), line("Second", 60))]), ["First", "Second"]);
});

// One OCR line whose words sit in runs starting at the given x positions, as
// when Tesseract joins two columns into a single line.
const spanning = (y: number, ...runs: [string, number][]) => {
  const words = runs.flatMap(([text, x]) => text.split(" ").map((word, i): ReadWord => ({ text: word, confidence: 90, bbox: box(x + i * 22, y) })));
  return { text: words.map((w) => w.text).join(" "), words, bbox: box(runs[0][1], y, words.at(-1)!.bbox.x1, y + 10) };
};
const stepNumbers = (part: ReturnType<typeof structurePage>) => part.blocks.flatMap((b) => b.kind === "steps" ? b.steps.map((s) => s.number) : []);

test("steps printed as a shuffled run are shown in ascending order without the check note", () => {
  const part = structurePage([block(line("3. Serve", 0), line("1. Open", 15), line("2. Heat", 30))]);
  assert.deepEqual(stepNumbers(part), [1, 2, 3]);
  assert.equal(part.blocks[0].kind === "steps" && part.blocks[0].checkOrder, false);
  assert.deepEqual(part.blocks[0].kind === "steps" && part.blocks[0].steps.map((s) => s.text), ["Open", "Heat", "Serve"]);
});

test("steps with a missing number keep printed order and the check note", () => {
  const part = structurePage([block(line("2. Heat", 0), line("1. Open", 15), line("4. Serve", 30))]);
  assert.deepEqual(stepNumbers(part), [2, 1, 4]);
  assert.equal(part.blocks[0].kind === "steps" && part.blocks[0].checkOrder, true);
});

test("a line spanning two columns is split at the gap and never merged into the step", () => {
  const part = structurePage([block(
    spanning(0, ["1. Remove bag from box.", 0], ["If you're not happy", 400]),
    spanning(15, ["2. Pierce the film.", 0], ["with your purchase,", 400]),
  )]);
  assert.deepEqual(part.blocks.map((b) => b.kind === "steps" ? b.steps.map((s) => s.text) : b.text), [
    ["Remove bag from box.", "Pierce the film."],
    "If you're not happy with your purchase,",
  ]);
});

test("lines from different blocks are not merged into one paragraph", () => {
  const part = structurePage([block(line("keep cool and", 0)), block(line("dry place", 12))]);
  assert.deepEqual(part.blocks.map((b) => b.text), ["keep cool and", "dry place"]);
});

test("blocks read top to bottom, then by column, with a full-width heading first", () => {
  const wideLine = (text: string, y: number) => ({ ...line(text, y), bbox: box(0, y, 500, y + 10) });
  const part = structurePage([
    block(line("right column text", 40, 90, 300)),
    block(line("left column text", 40, 90, 0)),
    block(wideLine("Full width introduction text", 0)),
    block(line("left more", 60, 90, 0)),
  ]);
  assert.deepEqual(part.blocks.map((b) => b.text), ["Full width introduction text", "left column text", "left more", "right column text"]);
});

test("splitting and reordering never drop words", () => {
  const blocks = [block(spanning(0, ["a b", 0], ["c d", 400]), spanning(15, ["e", 0], ["f", 400])), block(line("g h", 40, 90, 200))];
  const words = (p: ReturnType<typeof structurePage>) => p.blocks.flatMap((b) => b.kind === "steps" ? b.steps.flatMap((s) => s.words) : b.words).map((w) => w.text).sort();
  assert.deepEqual(words(structurePage(blocks)), ["a", "b", "c", "d", "e", "f", "g", "h"]);
});

test("a table row keeps its values after a wide gap, but a step after the gap still splits", () => {
  const part = structurePage([block(spanning(0, ["Energy", 0], ["464kJ 5%", 300]))]);
  assert.deepEqual(part.blocks.map((b) => b.text), ["Energy 464kJ 5%"]);
  const steps = structurePage([block(spanning(0, ["Keep frozen.", 0], ["2. Pierce film", 300]))]);
  assert.deepEqual(steps.blocks.map((b) => b.kind), ["paragraph", "steps"]);
});
