import { test } from "node:test";
import assert from "node:assert/strict";
import { ReadHistory, readText } from "../src/read-history.ts";
import type { ReadDocument } from "../src/read-structure.ts";

const document = (): ReadDocument => ({ parts: [{ number: 1, blocks: [
  { kind: "heading", text: "Directions", words: [] },
  { kind: "paragraph", text: "Keep cool.", words: [] },
  { kind: "steps", text: "", checkOrder: false, steps: [{ number: 2, text: "Shake well", words: [] }] },
  { kind: "nutrition", text: "", perServe: "Per serve", per100: "Per 100 g", servingSize: { state: "not-read", text: "", words: [] }, servingsPerPackage: { state: "not-read", text: "", words: [] }, rows: [{ label: "Energy", perServe: { state: "confirmed", text: "480 kJ", words: [] }, per100: { state: "unclear", text: "1600 kJ", words: [] } }] },
] }], unclearWords: 0, unclearCells: 1, tableLayoutFailed: false });

function storage(fail = false): Storage {
  const data = new Map<string, string>();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { if (fail && key === "read-history-v1") throw Error("quota"); data.set(key, value); }, removeItem: (key) => { if (fail && key === "read-history-v1") throw Error("quota"); data.delete(key); }, clear: () => data.clear(), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } };
}

test("plain text preserves steps and uncertain table cells", () => {
  assert.equal(readText(document()), "Directions\nKeep cool.\n2. Shake well\nEnergy: 480 kJ per serve, 1600 kJ (unclear) per 100 g");
  const liquid = document();
  const table = liquid.parts[0].blocks[3];
  if (table.kind !== "nutrition") throw Error("fixture");
  table.per100 = "Per 100 mL";
  assert.match(readText(liquid), /1600 kJ \(unclear\) per 100 mL/u);
});

test("saved reads are opt-in and reload without image or boxes", () => {
  const localStorage = storage();
  (globalThis as { window?: unknown }).window = { localStorage };
  const history = new ReadHistory();
  assert.equal(history.entries.length, 0);
  const value = document();
  (value.parts[0].blocks[1] as { photo?: string }).photo = "secret photo";
  assert.equal(history.save(value).ok, true);
  assert.equal(history.entries[0].title, "Directions");
  assert.equal(new ReadHistory().entries.length, 1);
  assert.doesNotMatch(localStorage.getItem("read-history-v1")!, /secret photo|bbox|data:image/u);
});

test("malformed saved JSON is ignored", () => {
  const localStorage = storage();
  localStorage.setItem("read-history-v1", '[{"id":"x","document":{"parts":"bad"}}]');
  (globalThis as { window?: unknown }).window = { localStorage };
  assert.equal(new ReadHistory().entries.length, 0);
});

test("storage failure does not claim a save or deletion", () => {
  const localStorage = storage(true);
  (globalThis as { window?: unknown }).window = { localStorage };
  const history = new ReadHistory();
  assert.equal(history.save(document()).ok, false);
  assert.equal(history.entries.length, 0);
  assert.equal(history.clear(), false);
});

test("caps entries and truncates only at complete blocks", () => {
  const localStorage = storage();
  (globalThis as { window?: unknown }).window = { localStorage };
  const history = new ReadHistory();
  for (let i = 0; i < 21; i++) assert.equal(history.save(document()).ok, true);
  assert.equal(history.entries.length, 20);
  const long = document();
  long.parts[0].blocks.push(...Array.from({ length: 40 }, () => ({ kind: "paragraph" as const, text: "x".repeat(1000), words: [] })));
  const saved = history.save(long);
  assert.equal(saved.ok, true);
  assert.equal(saved.entry?.truncated, true);
  assert.equal(saved.entry?.document.parts[0].blocks.at(-1)?.text.length, 1000);
  assert.ok(localStorage.getItem("read-history-v1")!.length > 0);
});

test("unclear paragraph words survive save and reload without source boxes", () => {
  const localStorage = storage();
  (globalThis as { window?: unknown }).window = { localStorage };
  const value = document();
  value.parts[0].blocks[1] = { kind: "paragraph", text: "Keep cool.", words: [{ text: "Keep", confidence: 40, bbox: { x0: 1, y0: 1, x1: 4, y1: 4 }, unclear: true }] };
  assert.equal(new ReadHistory().save(value).ok, true);
  const restored = new ReadHistory().entries[0].document;
  assert.equal(readText(restored), "Directions\nKeep (unclear) cool.\n2. Shake well\nEnergy: 480 kJ per serve, 1600 kJ (unclear) per 100 g");
  assert.doesNotMatch(localStorage.getItem("read-history-v1")!, /bbox/u);
});

test("failed deletion keeps the saved entry", () => {
  const localStorage = storage();
  (globalThis as { window?: unknown }).window = { localStorage };
  const history = new ReadHistory();
  const saved = history.save(document());
  assert.ok(saved.entry);
  localStorage.removeItem = () => { throw Error("blocked"); };
  localStorage.setItem = () => { throw Error("blocked"); };
  assert.equal(history.delete(saved.entry.id), false);
  assert.equal(history.clear(), false);
  assert.equal(history.entries.length, 1);
});

test("truncation updates uncertainty counts to retained content", () => {
  const localStorage = storage();
  (globalThis as { window?: unknown }).window = { localStorage };
  const value = document();
  value.parts[0].blocks = [{ kind: "heading", text: "Directions", words: [] }, { kind: "paragraph", text: "x".repeat(34000), words: [{ text: "x", confidence: 0, unclear: true, bbox: { x0: 1, y0: 1, x1: 2, y1: 2 } }] }];
  value.unclearWords = 1;
  value.unclearCells = 0;
  const saved = new ReadHistory().save(value);
  assert.equal(saved.ok, true);
  assert.equal(saved.entry?.truncated, true);
  assert.equal(saved.entry?.document.unclearWords, 0);
});
