import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_RECORDS, MAX_VALUE_BYTES, readRecords, type NfcRecord } from "../src/nfc-records.ts";

const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const utf8 = (text: string) => view(new TextEncoder().encode(text));
const text = (value: string): NfcRecord => ({ recordType: "text", encoding: "utf-8", data: utf8(value) });
const url = (value: string): NfcRecord => ({ recordType: "url", data: utf8(value) });
const items = (...pairs: [string, string][]) => ({
  kind: "items",
  items: pairs.map(([rawValue, format]) => ({ rawValue, format })),
});

test("text, url, and text mime records become items in tag order", () => {
  const mime: NfcRecord = { recordType: "mime", mediaType: "text/plain", data: utf8("note") };
  assert.deepEqual(
    readRecords([text("SN-12"), url("https://example.com"), mime]),
    items(["SN-12", "nfc_text"], ["https://example.com", "nfc_url"], ["note", "nfc_text"]),
  );
});

test("a smart poster gives its link only", () => {
  const poster: NfcRecord = { recordType: "smart-poster", toRecords: () => [text("Menu"), url("https://example.com/m")] };
  assert.deepEqual(readRecords([poster]), items(["https://example.com/m", "nfc_url"]));
});

test("repeats and blanks are dropped, and kept values are not trimmed", () => {
  assert.deepEqual(readRecords([text(" A "), text(" A "), text("  ")]), items([" A ", "nfc_text"]));
});

test("utf-16 is big-endian unless marked, and unknown encodings read as utf-8", () => {
  const be = view(new Uint8Array([0x00, 0x41]));
  const le = view(new Uint8Array([0xff, 0xfe, 0x41, 0x00]));
  assert.deepEqual(readRecords([{ recordType: "text", encoding: "utf-16", data: be }]), items(["A", "nfc_text"]));
  assert.deepEqual(readRecords([{ recordType: "text", encoding: "utf-16", data: le }]), items(["A", "nfc_text"]));
  assert.deepEqual(readRecords([{ recordType: "text", encoding: "bogus", data: utf8("A") }]), items(["A", "nfc_text"]));
});

test("empty tags", () => {
  assert.deepEqual(readRecords([]), { kind: "empty" });
  assert.deepEqual(readRecords([{ recordType: "empty" }, text(" ")]), { kind: "empty" });
});

test("unreadable records are unsupported", () => {
  const throwing: NfcRecord = { recordType: "smart-poster", toRecords: () => { throw new Error("bad"); } };
  const invalid: NfcRecord = { recordType: "text", data: view(new Uint8Array([0xff])) };
  const image: NfcRecord = { recordType: "mime", mediaType: "image/png", data: utf8("x") };
  for (const record of [throwing, invalid, image, { recordType: "text" }, { recordType: "unknown" }]) {
    assert.deepEqual(readRecords([record]), { kind: "unsupported" });
  }
});

test("oversized records are skipped, never truncated", () => {
  const max = "a".repeat(MAX_VALUE_BYTES);
  assert.deepEqual(readRecords([text(max)]), items([max, "nfc_text"]));
  assert.deepEqual(readRecords([text(`${max}a`)]), { kind: "too-large" });
  assert.deepEqual(readRecords([text(`${max}a`), text("ok")]), items(["ok", "nfc_text"]));
});

test("only the first records count", () => {
  const many = Array.from({ length: MAX_RECORDS + 1 }, (_, i) => text(String(i)));
  const result = readRecords(many);
  assert.equal(result.kind === "items" && result.items.length, MAX_RECORDS);
});
