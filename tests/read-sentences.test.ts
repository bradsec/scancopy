import { test } from "node:test";
import assert from "node:assert/strict";
import { speechUnits } from "../src/read-sentences.ts";
import type { ReadDocument } from "../src/read-structure.ts";

test("splits sentences without splitting abbreviations or decimals", () => {
  const document: ReadDocument = { parts: [{ number: 1, blocks: [{ kind: "paragraph", text: "Dr. Lee measured 3.2 g. Then stirred.", words: [] }] }], unclearWords: 0, unclearCells: 0, tableLayoutFailed: false };
  assert.deepEqual(speechUnits(document).map((unit) => unit.text), ["Dr. Lee measured 3.2 g.", "Then stirred."]);
});

test("speaks printed step numbers, table rows and cell states in reading order", () => {
  const cell = (state: "confirmed" | "unclear" | "not-read", text: string) => ({ state, text, words: [] });
  const document: ReadDocument = { parts: [{ number: 1, blocks: [
    { kind: "steps", text: "", checkOrder: false, steps: [{ number: 2, text: "Mix well.", words: [] }] },
    { kind: "nutrition", text: "", perServe: "Per serve", per100: "Per 100 g", servingSize: cell("confirmed", "30 g"), servingsPerPackage: cell("confirmed", "3"), rows: [{ label: "Energy", perServe: cell("confirmed", "480 kJ"), per100: cell("unclear", "1079") }, { label: "Fat", perServe: cell("not-read", ""), per100: cell("confirmed", "10 g") }] },
    { kind: "paragraph", text: "", words: [] },
  ] }], unclearWords: 0, unclearCells: 1, tableLayoutFailed: false };
  const units = speechUnits(document);
  assert.deepEqual(units.map((unit) => unit.text), ["Step 2. Mix well.", "Energy. Per serve, 480 kilojoules. Per 100 grams, 1079, unclear, check the pack.", "Fat. Per serve, not read. Per 100 grams, 10 grams."]);
  assert.deepEqual(units.map(({ part, block, sentence }) => [part, block, sentence]), [[1, 0, 0], [1, 1, 0], [1, 1, 1]]);
});

test("marks uncertain running words in speech without changing source text", () => {
  const word = { text: "509", confidence: 30, bbox: { x0: 0, y0: 0, x1: 10, y1: 10 }, unclear: true };
  const document: ReadDocument = { parts: [{ number: 1, blocks: [{ kind: "paragraph", text: "Read 509 now.", words: [{ ...word, text: "Read", unclear: false }, word, { ...word, text: "now.", unclear: false }] }] }], unclearWords: 1, unclearCells: 0, tableLayoutFailed: false };
  assert.deepEqual(speechUnits(document).map((unit) => unit.text), ["Read 509, unclear, check the pack now."]);
  assert.equal(document.parts[0].blocks[0].text, "Read 509 now.");
});
