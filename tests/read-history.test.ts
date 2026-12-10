import { test } from "node:test";
import assert from "node:assert/strict";
import { ReadHistory, mergeHistory, readPreview, readText, type SavedRead } from "../src/read-history.ts";
import { S } from "../src/strings.ts";
import type { ReadDocument } from "../src/read-structure.ts";

const document = (): ReadDocument => ({ parts: [{ number: 1, blocks: [
  { kind: "heading", text: "Directions", words: [] },
  { kind: "paragraph", text: "Keep cool.", words: [] },
  { kind: "steps", text: "", checkOrder: false, steps: [{ number: 2, text: "Shake well", words: [] }] },
] }], unclearWords: 0 });

function storage(fail = false): Storage {
  const data = new Map<string, string>();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { if (fail && key === "read-history-v1") throw Error("quota"); data.set(key, value); }, removeItem: (key) => { if (fail && key === "read-history-v1") throw Error("quota"); data.delete(key); }, clear: () => data.clear(), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } };
}

test("plain text preserves steps", () => {
  assert.equal(readText(document()), "Directions\nKeep cool.\n2. Shake well");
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
  assert.equal(readText(restored), "Directions\nKeep (unclear) cool.\n2. Shake well");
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
  const saved = new ReadHistory().save(value);
  assert.equal(saved.ok, true);
  assert.equal(saved.entry?.truncated, true);
  assert.equal(saved.entry?.document.unclearWords, 0);
});

test("saved reads need no nutrition fields and recount unclear words on load", () => {
  const localStorage = storage();
  localStorage.setItem("read-history-v1", JSON.stringify([{ id: "x", time: 1, title: "Directions", truncated: false, document: { unclearWords: 9, parts: [{ number: 1, blocks: [
    { kind: "paragraph", text: "Keep cool.", words: [{ text: "Keep", unclear: true }] },
  ] }] } }]));
  (globalThis as { window?: unknown }).window = { localStorage };
  const entries = new ReadHistory().entries;
  assert.equal(entries.length, 1);
  assert.equal(entries[0].document.unclearWords, 1);
  assert.deepEqual(Object.keys(entries[0].document).sort(), ["parts", "unclearWords"]);
});

const saved = (id: string, time: number): SavedRead => ({ id, time, title: id, document: document(), truncated: false });

test("History merges scans and saved reads newest first, reads first on a tie", () => {
  const merged = mergeHistory(
    [{ value: "a", format: "ean_13", time: 30 }, { value: "b", format: "qr_code", time: 10 }],
    [saved("r1", 20), saved("r2", 10)],
  );
  assert.deepEqual(merged.map((row) => row.kind === "scan" ? row.entry.value : row.entry.id), ["a", "r1", "r2", "b"]);
  assert.deepEqual(mergeHistory([], []), []);
});

test("counts and the Clear all question name both stores", () => {
  assert.equal(S.HISTORY_COUNT_MIXED(12, 0), "12 scans on this device");
  assert.equal(S.HISTORY_COUNT_MIXED(1, 1), "1 scan, 1 saved read on this device");
  assert.equal(S.HISTORY_COUNT_MIXED(0, 3), "0 scans, 3 saved reads on this device");
  assert.equal(S.CONFIRM_CLEAR_MIXED(12, 0), "Clear all 12 scans? This can't be undone.");
  assert.equal(S.CONFIRM_CLEAR_MIXED(12, 3), "Clear all 12 scans and 3 saved reads? This can't be undone.");
  assert.equal(S.CONFIRM_CLEAR_MIXED(0, 1), "Clear 1 saved read? This can't be undone.");
  assert.equal(S.CTRL_HISTORY_ARIA(2, 1), "History, 2 scans, 1 saved read");
  assert.equal(S.CTRL_HISTORY_ARIA(1, 0), "History, 1 scan");
});

test("Read row meta omits zero counts and flags truncation; preview skips the title", () => {
  assert.equal(S.HISTORY_READ_META("Today 14:02", 2, 3, false), "Today 14:02 · 2 parts · 3 unclear");
  assert.equal(S.HISTORY_READ_META("Today 14:02", 1, 0, true), "Today 14:02 · truncated");
  assert.equal(readPreview(saved("Directions", 1)), "Keep cool. 2. Shake well");
  const long = { ...saved("Title", 1), document: { parts: [{ number: 1, blocks: [{ kind: "paragraph" as const, text: "x".repeat(200), words: [] }] }], unclearWords: 0 } };
  assert.equal(readPreview(long).length, 80);
});
