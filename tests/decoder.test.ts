import { test } from "node:test";
import assert from "node:assert/strict";
import { pickClosestInBand, type Detection } from "../src/decoder.ts";

const detection = (value: string, x: number, y: number): Detection => ({
  rawValue: value,
  boundingBox: { x, y, width: 10, height: 10 },
}) as Detection;

test("Narrow picks the nearest centre inside the band", () => {
  const band = { x: 20, y: 20, width: 100, height: 40 };
  const outside = detection("outside", 65, 14);
  const farther = detection("farther", 30, 25);
  const nearest = detection("nearest", 70, 35);
  assert.equal(pickClosestInBand([outside, farther, nearest], band), nearest);
  assert.equal(pickClosestInBand([outside, detection("", 70, 35)], band), undefined);
  assert.equal(pickClosestInBand([detection("edge", 15, 15)], band)?.rawValue, "edge");
});
