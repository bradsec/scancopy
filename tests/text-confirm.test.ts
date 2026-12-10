import { test } from "node:test";
import assert from "node:assert/strict";
import { confirmTextRead } from "../src/text-confirm.ts";

test("three equal consecutive reads confirm once", () => {
  const first = confirmTextRead(null, "QP058", true);
  assert.deepEqual(first, { candidate: { value: "QP058", reads: 1 }, confirmed: false });
  const second = confirmTextRead(first.candidate, "QP058", true);
  assert.deepEqual(second, { candidate: { value: "QP058", reads: 2 }, confirmed: false });
  assert.deepEqual(confirmTextRead(second.candidate, "QP058", true), { candidate: { value: "QP058", reads: 3 }, confirmed: true });
});

test("changed, empty, and stale reads do not confirm", () => {
  const previous = { value: "QP058", reads: 2 };
  assert.deepEqual(confirmTextRead(previous, "QP059", true), { candidate: { value: "QP059", reads: 1 }, confirmed: false });
  assert.deepEqual(confirmTextRead(previous, null, true), { candidate: null, confirmed: false });
  assert.deepEqual(confirmTextRead(previous, "QP058", false), { candidate: previous, confirmed: false });
});
