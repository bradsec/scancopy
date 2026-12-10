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
  assert.deepEqual(findMatches({ kind: "code", prefix: "QP", chars: "any" }, [{ words: [{ ...words[0], symbols: [MIN_SYMBOL_CONFIDENCE - 1] }] }]), []);
  assert.deepEqual(findMatches({ kind: "code", prefix: "QP", chars: "any" }, [{ text: "QP1238", words: [words[0], { ...words[1], symbols: [MIN_SYMBOL_CONFIDENCE - 1] }] }]), []);
});

test("code validates optional rules and bounded literal ends", () => {
  const code = (prefix = "", suffix = "", length = "", chars = "any" as const) =>
    buildPattern({ kind: "code", prefix, suffix, length, chars });
  assert.deepEqual(code("", "", "10"), { ok: false, error: "rule" });
  assert.deepEqual(code(), { ok: false, error: "rule" });
  assert.deepEqual(code("Q!"), { ok: false, error: "prefix" });
  assert.deepEqual(code("", "x!"), { ok: false, error: "suffix" });
  assert.deepEqual(code("A."), { ok: false, error: "prefix" });
  assert.deepEqual(code("", "A."), { ok: false, error: "suffix" });
  assert.deepEqual(code("A-_/", "", ""), { ok: true, pattern: { kind: "code", prefix: "A-_/", chars: "any" } });
  assert.deepEqual(code("Q".repeat(17)), { ok: false, error: "prefix" });
  assert.deepEqual(code("", "X".repeat(17)), { ok: false, error: "suffix" });
  assert.deepEqual(code("QP", "-X", "3"), { ok: false, error: "length" });
  assert.deepEqual(code("AB", "BC", "4"), { ok: false, error: "length" });
  assert.deepEqual(code("", "BC", "2"), { ok: false, error: "length" });
  assert.deepEqual(code("QP", "9", "4"), { ok: true, pattern: { kind: "code", prefix: "QP", suffix: "9", length: 4, chars: "any" } });
  assert.deepEqual(code("", "-X"), { ok: true, pattern: { kind: "code", suffix: "-X", chars: "any" } });
  assert.deepEqual(code("", "", "10", "alnum"), { ok: true, pattern: { kind: "code", length: 10, chars: "alnum" } });
  assert.deepEqual(code("", "", "10", "alpha"), { ok: true, pattern: { kind: "code", length: 10, chars: "alpha" } });
});

test("code character rules check only the middle", () => {
  const values = (pattern: Pattern, text: string) => findMatches(pattern, [line([text, 0])]).map((match) => match.value);
  assert.deepEqual(values({ kind: "code", prefix: "SN", chars: "digits" }, "SN12345"), ["SN12345"]);
  assert.deepEqual(values({ kind: "code", prefix: "INV2024", chars: "alpha" }, "INV2024ABC"), ["INV2024ABC"]);
  assert.deepEqual(values({ kind: "code", prefix: "AB", suffix: "12", chars: "alnum" }, "ABA1-212"), ["ABA1-212"]);
  assert.deepEqual(values({ kind: "code", prefix: "SN", chars: "digits" }, "SN12A"), []);
});

test("code requires a non-empty middle after literal ends", () => {
  const values = (pattern: Pattern, text: string) => findMatches(pattern, [line([text, 0])]).map((match) => match.value);
  assert.deepEqual(values({ kind: "code", prefix: "AB", suffix: "BC", chars: "any" }, "ABC"), []);
  assert.deepEqual(values({ kind: "code", prefix: "AB", suffix: "BC", chars: "any" }, "ABXBC"), ["ABXBC"]);
  assert.deepEqual(values({ kind: "code", suffix: "S", chars: "any" }, "S"), []);
});

test("code preserves letters in alpha and alnum middles", () => {
  const values = (pattern: Pattern, text: string) => findMatches(pattern, [line([text, 0])]).map((match) => match.value);
  assert.deepEqual(values({ kind: "code", chars: "alnum" }, "X-12B"), ["X-12B"]);
  assert.deepEqual(values({ kind: "code", prefix: "A-", chars: "alnum" }, "A-X12B"), ["A-X12B"]);
  assert.deepEqual(values({ kind: "code", prefix: "INV2024", chars: "alpha" }, "INV2024BI"), ["INV2024BI"]);
});

test("code matches ends, combined rules, character rules and literal case", () => {
  const values = (pattern: Pattern, ...texts: string[]) => findMatches(pattern, [line(...texts.map((text, i) => [text, i * 200] as [string, number]))]).map((m) => m.value);
  assert.deepEqual(values({ kind: "code", prefix: "QP", chars: "any" }, "QP123", "qp123"), ["QP123"]);
  assert.deepEqual(values({ kind: "code", suffix: "-X", chars: "any" }, "ABC-X.", "ABC-x"), ["ABC-X"]);
  assert.deepEqual(values({ kind: "code", prefix: "QP", suffix: "9", chars: "any" }, "QP129", "QP128"), ["QP129"]);
  assert.deepEqual(values({ kind: "code", length: 10, chars: "alnum" }, "AB12CD34EF", "ABCDEFGHIJ", "1234567890"), ["AB12CD34EF"]);
  assert.deepEqual(values({ kind: "code", length: 10, chars: "alpha" }, "ABCDEFGHIJ", "AB12", "AB-CD.EFGH"), ["ABCDEFGHIJ", "AB-CD.EFGH"]);
  assert.deepEqual(values({ kind: "code", chars: "alnum" }, "AB-12_CD", "AB(12)"), ["AB-12_CD"]);
  assert.deepEqual(values({ kind: "code", suffix: "99", chars: "digits" }, "12-99", "AB99", "12-98"), ["12-99"]);
  assert.deepEqual(values({ kind: "code", suffix: "99", chars: "digits" }, "12O99"), ["12099"]);
  assert.deepEqual(values({ kind: "code", suffix: "OB", chars: "any" }, "12OB", "12O8"), ["12OB"]);
  assert.deepEqual(values({ kind: "code", prefix: "QP", suffix: "OB", chars: "any" }, "QP05BOB"), ["QP058OB"]);
});

test("code labels and targets compose every rule class", () => {
  const cases: [Pattern, string, string][] = [
    [{ kind: "code", prefix: "QP", chars: "any" }, "Starts QP", "codes starting with QP"],
    [{ kind: "code", suffix: "-X", chars: "any" }, "Ends -X", "codes ending with -X"],
    [{ kind: "code", length: 10, chars: "alnum" }, "Letters + digits, 10 chars", "10-character codes with letters and digits"],
    [{ kind: "code", chars: "alpha" }, "Letters", "letter codes"],
    [{ kind: "code", length: 10, chars: "alpha" }, "Letters, 10 chars", "10-character letter codes"],
    [{ kind: "code", prefix: "QP", length: 12, chars: "any" }, "Starts QP, 12 chars", "12-character codes starting with QP"],
    [{ kind: "code", prefix: "QP", suffix: "9", chars: "any" }, "Starts QP, Ends 9", "codes starting with QP and ending with 9"],
    [{ kind: "code", suffix: "99", chars: "digits" }, "Ends 99, digits", "digit codes ending with 99"],
    [{ kind: "code", prefix: "QP", suffix: "9", length: 12, chars: "alnum" }, "Starts QP, Ends 9, Letters + digits, 12 chars", "12-character codes with letters and digits starting with QP and ending with 9"],
  ];
  for (const [pattern, label, target] of cases) {
    assert.equal(patternLabel(pattern), label);
    assert.equal(patternTarget(pattern), target);
  }
});

test("stored starts migrate to code and dedupe alongside new code", () => {
  const old = { kind: "starts", letters: "QP", length: 11 };
  const code = { kind: "code", prefix: "QP", length: 11, chars: "any" };
  assert.deepEqual(parsePattern(old), code);
  assert.deepEqual(parseStore(JSON.stringify({ recent: [old, code], last: old })), { recent: [code], last: code });
  const longOld = { kind: "starts", letters: "Q".repeat(20), length: 21 };
  assert.equal(parsePattern(longOld), null);
  assert.equal(parsePattern({ kind: "code", prefix: longOld.letters, length: 21, chars: "any" }), null);
  assert.deepEqual(parseStore(JSON.stringify({ recent: [longOld, old], last: longOld })), { recent: [code], last: null });
  assert.equal(parsePattern({ ...code, chars: "bad" }), null);
  assert.deepEqual(parsePattern({ kind: "code", chars: "alpha" }), { kind: "code", chars: "alpha" });
});

test("code keeps trimmed literal start and validates length", () => {
  assert.deepEqual(buildPattern({ kind: "code", prefix: " Qp1 ", suffix: "", length: "", chars: "any" }), { ok: true, pattern: { kind: "code", prefix: "Qp1", chars: "any" } });
  assert.deepEqual(buildPattern({ kind: "code", prefix: "QP", suffix: "", length: "65", chars: "any" }), { ok: false, error: "range" });
  assert.deepEqual(buildPattern({ kind: "code", prefix: "QP", suffix: "", length: "4.5", chars: "any" }), { ok: false, error: "range" });
  assert.deepEqual(buildPattern({ kind: "code", prefix: "QP", suffix: "", length: "2", chars: "any" }), { ok: false, error: "length" });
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
  const matches = findMatches({ kind: "code", prefix: "QP", chars: "any" }, lines);
  assert.deepEqual(matches.map((m) => m.value), ["QP123456785"]);
  assert.deepEqual(matches[0].bbox, lines[0].words[1].bbox);
});

test("starts-with matches words with the exact-case prefix and a suffix", () => {
  const lines = [line(["thisexample", 0], ["Thisexample", 150], ["This", 300])];
  assert.deepEqual(findMatches({ kind: "code", prefix: "This", chars: "any" }, lines).map((m) => m.value), ["Thisexample"]);
});

test("starts-with keeps internal punctuation and trims sentence wrappers", () => {
  const pattern = { kind: "code", prefix: "EXAMPLE", chars: "any" } as const;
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
  const matches = findMatches({ kind: "code", prefix: "EXAMPLE", length: 13, chars: "any" }, lines);
  assert.deepEqual(matches.map((m) => m.value), ["EXAMPLE/12/AB"]);
});

test("starts-with normalizes each eligible run and preserves separators", () => {
  const lines = [line(["EXAMPLE-O5B", 0], ["EXAMPLE/O5B-SB_12A(I2)", 200])];
  const matches = findMatches({ kind: "code", prefix: "EXAMPLE", chars: "any" }, lines);
  assert.deepEqual(matches.map((m) => m.value), ["EXAMPLE-058", "EXAMPLE/058-SB_12A(12)"]);
});

test("starts-with uses line whitespace and unions split word boxes for nearest selection", () => {
  const lines = [{
    ...line(["EXAMPLE", 0], ["-12", 70], ["/AB", 100], ["EXAMPLE99", 150]),
    text: "EXAMPLE-12/AB EXAMPLE99\n",
  }];
  const matches = findMatches({ kind: "code", prefix: "EXAMPLE", chars: "any" }, lines);
  assert.deepEqual(matches, [
    { value: "EXAMPLE-12/AB", bbox: box(0, 0, 130, 20) },
    { value: "EXAMPLE99", bbox: box(150, 0, 240, 20) },
  ]);
  assert.equal(pickNearest(matches, 125, 10)?.value, "EXAMPLE-12/AB");
});

test("starts-with respects the whole word's length", () => {
  const lines = [line(["QP123", 0], ["QP123456789", 100], ["QP1234567890", 250])];
  assert.deepEqual(findMatches({ kind: "code", prefix: "QP", length: 11, chars: "any" }, lines).map((m) => m.value), ["QP123456789"]);
});

test("starts-with normalizes suffixes with digits and only digit lookalikes", () => {
  const matches = findMatches({ kind: "code", prefix: "QP", chars: "any" }, [
    line(["QP05B", 0], ["QPOSB", 100], ["QP12A", 200]),
  ]);
  assert.deepEqual(matches.map((match) => match.value), ["QP058", "QPOSB", "QP12A"]);
});

test("starts-with preserves digit lookalikes in an alphanumeric prefix", () => {
  const matches = findMatches({ kind: "code", prefix: "O2", chars: "any" }, [line(["O205B", 0], ["O2B", 100])]);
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
  assert.deepEqual(parsePattern({ kind: "code", prefix: "QP", chars: "any" }), { kind: "code", prefix: "QP", chars: "any" });
  assert.deepEqual(parsePattern({ kind: "code", prefix: "QP", length: 11, chars: "any" }), { kind: "code", prefix: "QP", length: 11, chars: "any" });
  assert.deepEqual(parsePattern({ kind: "starts", letters: "Qp1" }), { kind: "code", prefix: "Qp1", chars: "any" });
  assert.equal(parsePattern({ kind: "starts", letters: "Q-1" }), null);
  assert.equal(parsePattern({ kind: "code", prefix: "QP", length: 2, chars: "any" }), null);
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
  assert.notEqual(patternKey({ kind: "code", prefix: "QP", chars: "any" }), patternKey({ kind: "code", prefix: "QP", length: 11, chars: "any" }));
});

test("patternTarget phrases each pattern to follow 'Looking for'", () => {
  assert.equal(patternTarget({ kind: "code", prefix: "QP", chars: "any" }), "codes starting with QP");
  assert.equal(patternTarget({ kind: "code", prefix: "QP", length: 12, chars: "any" }), "12-character codes starting with QP");
  assert.equal(patternTarget({ kind: "digits", count: 9 }), "9-digit numbers");
  assert.equal(patternTarget({ kind: "custom", source: "INV-[0-9]{6}" }), "text matching INV-[0-9]{6}");
});
