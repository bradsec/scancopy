import { test } from "node:test";
import assert from "node:assert/strict";
import { codesInArea, coverTransform, placeMarkers, TARGET, visibleMediaArea } from "../src/code-choice.ts";
import {
  CODE_TYPE_KEY,
  formatsFor,
  nextCodeType,
  readCodeType,
} from "../src/code-type.ts";

const code = (value: string, x: number, y: number, format = "ean_13", size = 10) => ({
  rawValue: value,
  format,
  boundingBox: { x, y, width: size, height: size },
});

test("distinct codes merge by value and keep the instance nearest the centre", () => {
  const area = { x: 0, y: 0, width: 200, height: 100 };
  const farQr = code("same", 10, 10, "qr_code");
  const nearEan = code("same", 90, 40, "ean_13");
  const other = code("other", 150, 45, "qr_code");
  const result = codesInArea([farQr, other, nearEan], area);
  assert.deepEqual(result.map((c) => c.rawValue), ["same", "other"]);
  assert.equal(result[0], nearEan);
  assert.equal(result[0].format, "ean_13");
});

test("codes outside the guide or without a value do not count", () => {
  const band = { x: 0, y: 40, width: 200, height: 20 };
  const inside = code("inside", 120, 45);
  const above = code("above", 95, 0);
  const empty = code("", 95, 45);
  assert.deepEqual(codesInArea([above, empty, inside], band), [inside]);
  assert.deepEqual(codesInArea([above], band), []);
});

test("codes are ordered by distance from the area centre, nearest first", () => {
  const area = { x: 0, y: 0, width: 300, height: 300 };
  const a = code("a", 0, 0);
  const b = code("b", 145, 145);
  const c = code("c", 200, 145);
  assert.deepEqual(codesInArea([a, c, b], area).map((x) => x.rawValue), ["b", "c", "a"]);
});

test("type maps to its formats; Barcode excludes QR and 2D, QR is QR only", () => {
  const linear = formatsFor("linear");
  assert.deepEqual([...formatsFor("qr")], ["qr_code"]);
  assert.equal(linear.length, 9);
  for (const format of ["qr_code", "data_matrix", "pdf417", "aztec"]) {
    assert.equal(linear.includes(format as never), false, format);
  }
  assert.equal(formatsFor("all").length, 13);
  for (const format of [...linear, "qr_code", "data_matrix", "pdf417", "aztec"]) {
    assert.ok(formatsFor("all").includes(format as never), format);
  }
});

test("type cycles All, Barcode, QR and a stored value falls back to All", () => {
  assert.equal(nextCodeType("all"), "linear");
  assert.equal(nextCodeType("linear"), "qr");
  assert.equal(nextCodeType("qr"), "all");
  const data = new Map<string, string>();
  const storage = { getItem: (key: string) => data.get(key) ?? null };
  assert.equal(readCodeType(storage), "all");
  data.set(CODE_TYPE_KEY, "qr");
  assert.equal(readCodeType(storage), "qr");
  data.set(CODE_TYPE_KEY, "linear");
  assert.equal(readCodeType(storage), "linear");
  for (const bad of ["barcode", "QR", "", "null", "\"qr\""]) {
    data.set(CODE_TYPE_KEY, bad);
    assert.equal(readCodeType(storage), "all", bad);
  }
  const blocked = { getItem: () => { throw new DOMException("denied", "SecurityError"); } };
  assert.equal(readCodeType(blocked), "all");
});

test("cover transform maps media pixels through cover scale and zoom", () => {
  // 1280x720 media covering a 390x844 box: scale 844/720, centred.
  const map = coverTransform({ left: 0, top: 0, width: 390, height: 844 }, 1280, 720);
  assert.ok(map);
  const scale = 844 / 720;
  const centre = map({ x: 640, y: 360 });
  assert.ok(Math.abs(centre.x - 195) < 1e-9 && Math.abs(centre.y - 422) < 1e-9);
  assert.ok(Math.abs(map({ x: 0, y: 0 }).x - (195 - 640 * scale)) < 1e-9);
  // A 2x digital zoom doubles the box about its centre.
  const zoomed = coverTransform({ left: -195, top: -422, width: 780, height: 1688 }, 1280, 720);
  assert.ok(zoomed);
  const p = zoomed({ x: 700, y: 360 });
  assert.ok(Math.abs(p.x - (195 + 60 * scale * 2)) < 1e-9 && Math.abs(p.y - 422) < 1e-9);
  assert.equal(coverTransform({ left: 0, top: 0, width: 0, height: 0 }, 1280, 720), null);
});

test("markers clamp inside the visible region and move on badge collision", () => {
  const region = { left: 0, top: 0, right: 400, bottom: 500 };
  const square = (x: number, y: number, size: number) => [
    { x, y }, { x: x + size, y }, { x: x + size, y: y + size }, { x, y: y + size },
  ];
  const [edge, small] = placeMarkers([square(-20, -20, 100), square(300, 480, 10)], region);
  assert.deepEqual(edge.badge, { x: 24, y: 24 });
  assert.deepEqual(small.badge, { x: 300, y: 476 });
  assert.equal(small.box.right - small.box.left, TARGET);
  assert.equal(small.box.bottom - small.box.top, TARGET);
  const [first, second] = placeMarkers([square(100, 100, 120), square(110, 110, 100)], region);
  assert.deepEqual(first.badge, { x: 100, y: 100 });
  assert.deepEqual(second.badge, { x: 210, y: 210 });
});

test("at full area only codes inside the visible part of a covered frame count", () => {
  // 1280x720 frame covering a 390x844 portrait view: about 333 media px wide show.
  const view = { left: 0, top: 0, width: 390, height: 844 };
  const scale = 844 / 720;
  const media = { left: (390 - 1280 * scale) / 2, top: 0, width: 1280 * scale, height: 844 };
  const visible = visibleMediaArea(view, media, 1280, 720);
  assert.ok(visible);
  assert.ok(Math.abs(visible.width - 390 / scale) < 1e-6 && Math.abs(visible.x - (640 - 195 / scale)) < 1e-6);
  assert.equal(visible.height, 720);
  const centred = code("centre", 635, 355);
  const leftEdge = code("left", 20, 355, "qr_code");
  assert.deepEqual(codesInArea([centred, leftEdge], visible), [centred]);
  assert.deepEqual(codesInArea([leftEdge], visible), []);
  // A 2x digital zoom halves the visible part about the centre.
  const zoomed = { left: media.left * 2 - 195, top: -422, width: media.width * 2, height: 1688 };
  const half = visibleMediaArea(view, zoomed, 1280, 720);
  assert.ok(half);
  assert.ok(Math.abs(half.width - visible.width / 2) < 1e-6 && Math.abs(half.height - 360) < 1e-6);
  assert.equal(visibleMediaArea(view, { left: 0, top: 0, width: 0, height: 0 }, 1280, 720), null);
});
