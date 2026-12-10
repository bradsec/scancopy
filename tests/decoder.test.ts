import { test } from "node:test";
import assert from "node:assert/strict";
import { codesInArea } from "../src/code-choice.ts";
import type { Detection } from "../src/decoder.ts";
import { nextScanArea, readScanAreas, SCAN_AREA_KEY } from "../src/scan-area.ts";

const detection = (value: string, x: number, y: number): Detection => ({
  rawValue: value,
  boundingBox: { x, y, width: 10, height: 10 },
}) as Detection;

test("scan area picks the nearest centre inside any rectangle", () => {
  const band = { x: 20, y: 20, width: 100, height: 40 };
  const outside = detection("outside", 65, 14);
  const farther = detection("farther", 30, 25);
  const nearest = detection("nearest", 70, 35);
  assert.equal(codesInArea([outside, farther, nearest], band)[0], nearest);
  assert.equal(codesInArea([outside, detection("", 70, 35)], band)[0], undefined);
  assert.equal(codesInArea([detection("edge", 15, 15)], band)[0]?.rawValue, "edge");
  assert.equal(codesInArea([detection("inside", 70, 65)], { x: 20, y: 20, width: 100, height: 100 })[0]?.rawValue, "inside");
});

test("scan area cycles in order and validates per-mode storage and migration", () => {
  let area = "1/1" as ReturnType<typeof nextScanArea>;
  for (const expected of ["2/3", "1/2", "1/4", "1/1"]) {
    area = nextScanArea(area);
    assert.equal(area, expected);
  }
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  };
  assert.deepEqual(readScanAreas(storage), { barcode: "1/1", text: "1/4" });
  data.set(SCAN_AREA_KEY, JSON.stringify({ barcode: "2/3", text: "bad" }));
  assert.deepEqual(readScanAreas(storage), { barcode: "2/3", text: "1/4" });
  data.set(SCAN_AREA_KEY, JSON.stringify({ barcode: "bad", text: "1/2" }));
  assert.deepEqual(readScanAreas(storage), { barcode: "1/1", text: "1/2" });
  data.delete(SCAN_AREA_KEY);
  data.set("barcode-narrow-v1", "true");
  assert.deepEqual(readScanAreas(storage), { barcode: "1/4", text: "1/4" });
  assert.equal(data.has("barcode-narrow-v1"), false);
  assert.deepEqual(readScanAreas(storage), { barcode: "1/4", text: "1/4" });
});
