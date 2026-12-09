import { test } from "node:test";
import assert from "node:assert/strict";
import { confirmTextRead } from "../src/text-confirm.ts";

test("two equal consecutive reads confirm once", () => {
  const first = confirmTextRead(null, "QP058", true);
  assert.deepEqual(first, { candidate: "QP058", confirmed: false });
  assert.deepEqual(confirmTextRead(first.candidate, "QP058", true), { candidate: "QP058", confirmed: true });
});

test("changed, empty, and stale reads do not confirm", () => {
  assert.deepEqual(confirmTextRead("QP058", "QP059", true), { candidate: "QP059", confirmed: false });
  assert.deepEqual(confirmTextRead("QP058", null, true), { candidate: null, confirmed: false });
  assert.deepEqual(confirmTextRead("QP058", "QP058", false), { candidate: "QP058", confirmed: false });
});
