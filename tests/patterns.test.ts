import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MIN_SYMBOL_CONFIDENCE,
  MIN_WORD_CONFIDENCE,
  buildPattern,
  confidentWords,
  patternTarget,
  findMatches,
  normalizeDigits,
  parsePattern,
  parseStore,
  patternKey,
  patternLabel,
  pickNearest,
  pushRecent,
  RECENT_CAP,
  type Pattern,
} from "../src/patterns.ts";

const box = (x0: number, y0: number, x1: number, y1: number) => ({ x0, y0, x1, y1 });
const line = (...words: [string, number][]) => ({
  words: words.map(([text, x]) => ({ text, bbox: box(x, 0, x + 10 * text.length, 20), confidence: 100 })),
});

test("confidence gate checks every covered word and symbol", () => {
  const words = line(["QP12", 0], ["38", 40]).words.map((word) => ({ ...word, confidence: 90, symbols: [95, 92] }));
  assert.equal(confidentWords(words), true);
  assert.equal(confidentWords([{ ...words[0], symbols: [95, MIN_SYMBOL_CONFIDENCE - 1] }, words[1]]), false);
  assert.equal(confidentWords([{ ...words[0], symbols: undefined }, words[1]]), true);
  assert.equal(confidentWords([{ ...words[0], confidence: MIN_WORD_CONFIDENCE - 1, symbols: undefined }, words[1]]), false);
  assert.deepEqual(findMatches({ kind: "custom", source: "QP12 38" }, [{ words: [{ ...words[0], symbols: [MIN_SYMBOL_CONFIDENCE - 1] }, words[1]] }]), []);
  assert.deepEqual(findMatches({ kind: "starts", letters: "QP" }, [{ words: [{ ...words[0], symbols: [MIN_SYMBOL_CONFIDENCE - 1] }] }]), []);
  assert.deepEqual(findMatches({ kind: "starts", letters: "QP" }, [{ text: "QP1238", words: [words[0], { ...words[1], symbols: [MIN_SYMBOL_CONFIDENCE - 1] }] }]), []);
});

test("starts-with: builds and labels an alphanumeric prefix in its original case", () => {
  const result = buildPattern({ kind: "starts", letters: " Qp1 ", length: "" });
  assert.deepEqual(result, { ok: true, pattern: { kind: "starts", letters: "Qp1" } });
  assert.ok(result.ok && result.pattern.kind === "starts");
  assert.equal(patternLabel(result.pattern), "Starts with Qp1");
  assert.equal(patternLabel({ ...result.pattern, length: 11 }), "Starts with Qp1 (11 characters)");
});

test("starts-with: rejects invalid prefixes and lengths", () => {
  assert.deepEqual(buildPattern({ kind: "starts", letters: "Q-1", length: "" }), { ok: false, error: "letters" });
  assert.deepEqual(buildPattern({ kind: "starts", letters: "", length: "" }), { ok: false, error: "letters" });
  assert.deepEqual(buildPattern({ kind: "starts", letters: "Q".repeat(64), length: "" }), { ok: false, error: "letters" });
  assert.deepEqual(buildPattern({ kind: "starts", letters: "QP", length: "65" }), { ok: false, error: "range" });
  assert.deepEqual(buildPattern({ kind: "starts", letters: "QP", length: "4.5" }), { ok: false, error: "range" });
  assert.deepEqual(buildPattern({ kind: "starts", letters: "QP", length: "2" }), { ok: false, error: "length" });
  assert.deepEqual(buildPattern({ kind: "starts", letters: "QP", length: "11" }), {
    ok: true,
    pattern: { kind: "starts", letters: "QP", length: 11 },
  });
});

test("digits: accepts 1 to 64, rejects others", () => {
  assert.deepEqual(buildPattern({ kind: "digits", count: "9" }), { ok: true, pattern: { kind: "digits", count: 9 } });
  assert.deepEqual(buildPattern({ kind: "digits", count: "" }), { ok: false, error: "digits" });
  assert.deepEqual(buildPattern({ kind: "digits", count: "abc" }), { ok: false, error: "digits" });
  assert.deepEqual(buildPattern({ kind: "digits", count: "0" }), { ok: false, error: "range" });
  assert.deepEqual(buildPattern({ kind: "digits", count: "65" }), { ok: false, error: "range" });
  assert.equal(patternLabel({ kind: "digits", count: 1 }), "1 digit");
  assert.equal(patternLabel({ kind: "digits", count: 9 }), "9 digits");
});

test("custom: rejects empty, invalid, empty-matching and catch-all", () => {
  assert.deepEqual(buildPattern({ kind: "custom", source: "  " }), { ok: false, error: "regex-empty" });
  assert.deepEqual(buildPattern({ kind: "custom", source: "QP[0-9" }), { ok: false, error: "regex-invalid" });
  for (const broad of ["a*", "x|", "^", "\\b", ".", ".+", "\\w+", "\\S+", "[A-Za-z0-9]"]) {
    assert.deepEqual(buildPattern({ kind: "custom", source: broad }), { ok: false, error: "regex-broad" }, broad);
  }
  assert.deepEqual(buildPattern({ kind: "custom", source: "QP\\d{9}" }), {
    ok: true,
    pattern: { kind: "custom", source: "QP\\d{9}" },
  });
  assert.equal(patternLabel({ kind: "custom", source: "QP\\d{9}" }), "Custom pattern: QP\\d{9}");
});

test("normalizeDigits maps O, I, l, S, B only in digit-like runs", () => {
  assert.equal(normalizeDigits("I23O5"), "12305");
  assert.equal(normalizeDigits("l2S4B"), "12548");
  assert.equal(normalizeDigits("OSB"), "OSB", "no real digit: leave letters alone");
  assert.equal(normalizeDigits("12A4"), "12A4", "other letters: not a number");
});

test("starts-with trims sentence punctuation and normalizes the digit part", () => {
  const lines = [line(["Report", 0], ["QP12345678S,", 100], ["ref", 300], ["55", 400])];
  const matches = findMatches({ kind: "starts", letters: "QP" }, lines);
  assert.deepEqual(matches.map((m) => m.value), ["QP123456785"]);
  assert.deepEqual(matches[0].bbox, lines[0].words[1].bbox);
});

test("starts-with matches words with the exact-case prefix and a suffix", () => {
  const lines = [line(["thisexample", 0], ["Thisexample", 150], ["This", 300])];
  assert.deepEqual(findMatches({ kind: "starts", letters: "This" }, lines).map((m) => m.value), ["Thisexample"]);
});

test("starts-with keeps internal punctuation and trims sentence wrappers", () => {
  const pattern = { kind: "starts", letters: "EXAMPLE" } as const;
  for (const [input, expected] of [
    ["EXAMPLE1234.567", "EXAMPLE1234.567"],
    ["EXAMPLE-1234-5678-0", "EXAMPLE-1234-5678-0"],
    ["EXAMPLE_1234(ABC)", "EXAMPLE_1234(ABC)"],
    ["EXAMPLE12.", "EXAMPLE12"],
    ["(EXAMPLE-12)", "EXAMPLE-12"],
    ["EXAMPLE/12/AB", "EXAMPLE/12/AB"],
    ["“EXAMPLE-12]!”", "EXAMPLE-12"],
    ["[EXAMPLE_1234(ABC)]", "EXAMPLE_1234(ABC)"],
    ["EXAMPLE(12))", "EXAMPLE(12)"],
    ["EXAMPLE/", "EXAMPLE/"],
  ]) {
    assert.deepEqual(findMatches(pattern, [line([input, 0])]).map((m) => m.value), [expected], input);
  }
});

test("starts-with counts separators toward total length", () => {
  const lines = [line(["EXAMPLE/12/AB.", 0], ["EXAMPLE12AB", 200])];
  const matches = findMatches({ kind: "starts", letters: "EXAMPLE", length: 13 }, lines);
  assert.deepEqual(matches.map((m) => m.value), ["EXAMPLE/12/AB"]);
});

test("starts-with normalizes each eligible run and preserves separators", () => {
  const lines = [line(["EXAMPLE-O5B", 0], ["EXAMPLE/O5B-SB_12A(I2)", 200])];
  const matches = findMatches({ kind: "starts", letters: "EXAMPLE" }, lines);
  assert.deepEqual(matches.map((m) => m.value), ["EXAMPLE-058", "EXAMPLE/058-SB_12A(12)"]);
});

test("starts-with uses line whitespace and unions split word boxes for nearest selection", () => {
  const lines = [{
    ...line(["EXAMPLE", 0], ["-12", 70], ["/AB", 100], ["EXAMPLE99", 150]),
    text: "EXAMPLE-12/AB EXAMPLE99\n",
  }];
  const matches = findMatches({ kind: "starts", letters: "EXAMPLE" }, lines);
  assert.deepEqual(matches, [
    { value: "EXAMPLE-12/AB", bbox: box(0, 0, 130, 20) },
    { value: "EXAMPLE99", bbox: box(150, 0, 240, 20) },
  ]);
  assert.equal(pickNearest(matches, 125, 10)?.value, "EXAMPLE-12/AB");
});

test("starts-with respects the whole word's length", () => {
  const lines = [line(["QP123", 0], ["QP123456789", 100], ["QP1234567890", 250])];
  assert.deepEqual(findMatches({ kind: "starts", letters: "QP", length: 11 }, lines).map((m) => m.value), ["QP123456789"]);
});

test("starts-with normalizes suffixes with digits and only digit lookalikes", () => {
  const matches = findMatches({ kind: "starts", letters: "QP" }, [
    line(["QP05B", 0], ["QPOSB", 100], ["QP12A", 200]),
  ]);
  assert.deepEqual(matches.map((match) => match.value), ["QP058", "QPOSB", "QP12A"]);
});

test("starts-with preserves digit lookalikes in an alphanumeric prefix", () => {
  const matches = findMatches({ kind: "starts", letters: "O2" }, [line(["O205B", 0], ["O2B", 100])]);
  assert.deepEqual(matches.map((match) => match.value), ["O2058", "O2B"]);
});

test("digits matches whole numeric tokens of the exact length only", () => {
  const lines = [line(["QP123456789", 0], ["1234567890", 200], ["(12345678O)", 400], ["55", 600])];
  assert.deepEqual(findMatches({ kind: "digits", count: 9 }, lines).map((m) => m.value), ["123456780"]);
  assert.deepEqual(findMatches({ kind: "digits", count: 2 }, lines).map((m) => m.value), ["55"]);
});

test("digits doesn't match inside punctuated chunks or split word boxes", () => {
  const lines = [
    line(["EXAMPLE-1234-5678-0", 0], ["1234.5678", 220], ["EXAMPLE/1234/AB", 340]),
    { ...line(["EXAMPLE-", 0], ["1234", 80]), text: "EXAMPLE-1234" },
  ];
  assert.deepEqual(findMatches({ kind: "digits", count: 4 }, lines), []);
});

test("custom matches across words and unions their boxes", () => {
  const lines = [{ ...line(["Report", 0], ["QP123456789", 100]), text: "ReportQP123456789" }];
  const matches = findMatches({ kind: "custom", source: "Report QP\\d+" }, lines);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].value, "Report QP123456789");
  assert.deepEqual(matches[0].bbox, box(0, 0, 210, 20));
  assert.deepEqual(findMatches({ kind: "custom", source: "qp\\d+" }, lines), [], "custom is case-sensitive");
});

test("pickNearest picks the match closest to the centre", () => {
  const matches = [
    { value: "A", bbox: box(0, 0, 10, 10) },
    { value: "B", bbox: box(45, 45, 55, 55) },
    { value: "C", bbox: box(90, 90, 100, 100) },
  ];
  assert.equal(pickNearest(matches, 50, 50)?.value, "B");
  assert.equal(pickNearest(matches, 100, 100)?.value, "C");
  assert.equal(pickNearest([], 0, 0), null);
});

test("parsePattern validates stored data", () => {
  assert.deepEqual(parsePattern({ kind: "starts", letters: "QP" }), { kind: "starts", letters: "QP" });
  assert.deepEqual(parsePattern({ kind: "starts", letters: "QP", length: 11 }), { kind: "starts", letters: "QP", length: 11 });
  assert.deepEqual(parsePattern({ kind: "starts", letters: "Qp1" }), { kind: "starts", letters: "Qp1" });
  assert.equal(parsePattern({ kind: "starts", letters: "Q-1" }), null);
  assert.equal(parsePattern({ kind: "starts", letters: "QP", length: 2 }), null);
  assert.equal(parsePattern({ kind: "digits", count: 99 }), null);
  assert.equal(parsePattern({ kind: "custom", source: ".*" }), null);
  assert.equal(parsePattern({ kind: "other" }), null);
  assert.equal(parsePattern("QP"), null);
  assert.equal(parsePattern(null), null);
});

test("parseStore drops invalid entries, dedupes, caps", () => {
  const many = Array.from({ length: 12 }, (_, i) => ({ kind: "digits", count: i + 1 }));
  const store = parseStore(JSON.stringify({ recent: [{ kind: "bad" }, ...many, many[0]], last: { kind: "digits", count: 3 } }));
  assert.equal(store.recent.length, RECENT_CAP);
  assert.deepEqual(store.recent[0], { kind: "digits", count: 1 });
  assert.deepEqual(store.last, { kind: "digits", count: 3 });
  assert.deepEqual(parseStore("not json"), { recent: [], last: null });
  assert.deepEqual(parseStore(JSON.stringify({ recent: "x", last: 5 })), { recent: [], last: null });
  assert.deepEqual(parseStore(null), { recent: [], last: null });
});

test("pushRecent puts newest first, dedupes, caps at 8", () => {
  let recent: Pattern[] = [];
  for (let i = 1; i <= 10; i++) recent = pushRecent(recent, { kind: "digits", count: i });
  assert.equal(recent.length, 8);
  assert.deepEqual(recent[0], { kind: "digits", count: 10 });
  recent = pushRecent(recent, { kind: "digits", count: 5 });
  assert.deepEqual(recent.map((p) => (p.kind === "digits" ? p.count : 0)), [5, 10, 9, 8, 7, 6, 4, 3]);
  assert.notEqual(patternKey({ kind: "starts", letters: "QP" }), patternKey({ kind: "starts", letters: "QP", length: 11 }));
});

test("patternTarget phrases each pattern to follow 'Looking for'", () => {
  assert.equal(patternTarget({ kind: "starts", letters: "QP" }), "codes starting with QP");
  assert.equal(patternTarget({ kind: "starts", letters: "QP", length: 12 }), "12-character codes starting with QP");
  assert.equal(patternTarget({ kind: "digits", count: 9 }), "9-digit numbers");
  assert.equal(patternTarget({ kind: "custom", source: "INV-[0-9]{6}" }), "text matching INV-[0-9]{6}");
});
