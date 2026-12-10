import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { NfcSession, nfcSupported } from "../src/nfc.ts";

class FakeReader extends EventTarget {
  static last: FakeReader;
  static outcome: () => Promise<void>;
  signal?: AbortSignal;
  constructor() { super(); FakeReader.last = this; }
  scan(options: { signal: AbortSignal }) { this.signal = options.signal; return FakeReader.outcome(); }
  tag(records: unknown[]) { this.dispatchEvent(Object.assign(new Event("reading"), { message: { records } })); }
}
const globals = globalThis as { NDEFReader?: unknown };
beforeEach(() => {
  globals.NDEFReader = FakeReader;
  FakeReader.outcome = () => Promise.resolve();
});
const quiet = { onReading() {}, onReadError() {} };

test("support follows NDEFReader", () => {
  assert.equal(nfcSupported(), true);
  delete globals.NDEFReader;
  assert.equal(nfcSupported(), false);
});

test("scan starts synchronously and delivers readings and read errors", async () => {
  const seen: unknown[] = [];
  const started = new NfcSession().start({ onReading: (r) => seen.push(r), onReadError: () => seen.push("error") });
  assert.ok(FakeReader.last.signal);
  assert.equal(await started, "scanning");
  FakeReader.last.tag([{ recordType: "empty" }]);
  FakeReader.last.dispatchEvent(new Event("readingerror"));
  assert.deepEqual(seen, [[{ recordType: "empty" }], "error"]);
});

test("failures map to kinds", async () => {
  const cases = { NotAllowedError: "denied", NotReadableError: "off", NotSupportedError: "no-nfc", NetworkError: "failed" };
  for (const [name, kind] of Object.entries(cases)) {
    FakeReader.outcome = () => Promise.reject(new DOMException("x", name));
    assert.equal(await new NfcSession().start(quiet), kind);
  }
});

test("a stopped session aborts, reports stopped, and ignores later tags", async () => {
  let fail: (error: unknown) => void = () => undefined;
  FakeReader.outcome = () => new Promise((_, reject) => { fail = reject; });
  const seen: unknown[] = [];
  const session = new NfcSession();
  const started = session.start({ onReading: (r) => seen.push(r), onReadError: () => seen.push("error") });
  session.stop();
  assert.equal(FakeReader.last.signal?.aborted, true);
  fail(new DOMException("x", "NotAllowedError"));
  assert.equal(await started, "stopped");
  FakeReader.last.tag([]);
  assert.deepEqual(seen, []);
});

test("starting again aborts the first scan", async () => {
  const session = new NfcSession();
  await session.start(quiet);
  const first = FakeReader.last;
  await session.start(quiet);
  assert.equal(first.signal?.aborted, true);
  assert.equal(FakeReader.last.signal?.aborted, false);
});
