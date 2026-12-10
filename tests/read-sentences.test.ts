import { test } from "node:test";
import assert from "node:assert/strict";
import { speechUnits } from "../src/read-sentences.ts";
import type { ReadDocument } from "../src/read-structure.ts";

test("splits sentences without splitting abbreviations or decimals", () => {
  const document: ReadDocument = { parts: [{ number: 1, blocks: [{ kind: "paragraph", text: "Dr. Lee measured 3.2 g. Then stirred.", words: [] }] }], unclearWords: 0, unclearCells: 0, tableLayoutFailed: false };
  assert.deepEqual(speechUnits(document).map((unit) => unit.text), ["Dr. Lee measured 3.2 g.", "Then stirred."]);
});

test("speaks printed step numbers in reading order", () => {
  const document: ReadDocument = { parts: [{ number: 1, blocks: [
    { kind: "steps", text: "", checkOrder: false, steps: [{ number: 2, text: "Mix well.", words: [] }] },
    { kind: "paragraph", text: "", words: [] },
  ] }], unclearWords: 0, unclearCells: 0, tableLayoutFailed: false };
  const units = speechUnits(document);
  assert.deepEqual(units.map((unit) => unit.text), ["Step 2. Mix well."]);
  assert.deepEqual(units.map(({ part, block, sentence }) => [part, block, sentence]), [[1, 0, 0]]);
});

test("marks uncertain running words in speech without changing source text", () => {
  const word = { text: "509", confidence: 30, bbox: { x0: 0, y0: 0, x1: 10, y1: 10 }, unclear: true };
  const document: ReadDocument = { parts: [{ number: 1, blocks: [{ kind: "paragraph", text: "Read 509 now.", words: [{ ...word, text: "Read", unclear: false }, word, { ...word, text: "now.", unclear: false }] }] }], unclearWords: 1, unclearCells: 0, tableLayoutFailed: false };
  assert.deepEqual(speechUnits(document).map((unit) => unit.text), ["Read 509, unclear, check the pack now."]);
  assert.equal(document.parts[0].blocks[0].text, "Read 509 now.");
});

test("unclear word at a sentence end keeps sentence boundaries", () => {
  const word = { text: "Stop.", confidence: 30, bbox: { x0: 0, y0: 0, x1: 10, y1: 10 }, unclear: true };
  const document: ReadDocument = { parts: [{ number: 1, blocks: [{ kind: "paragraph", text: "Stop. Go now.", words: [word] }] }], unclearWords: 1, unclearCells: 0, tableLayoutFailed: false };
  assert.deepEqual(speechUnits(document).map((unit) => unit.text), ["Stop., unclear, check the pack", "Go now."]);
});
