import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MIN_SYMBOL_CONFIDENCE,
  MIN_WORD_CONFIDENCE,
  buildPattern,
  characterSummary,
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
  assert.deepEqual(findMatches({ kind: "code", prefix: "QP", letters: false, numbers: false, symbols: false }, [{ words: [{ ...words[0], symbols: [MIN_SYMBOL_CONFIDENCE - 1] }] }]), []);
  assert.deepEqual(findMatches({ kind: "code", prefix: "QP", letters: false, numbers: false, symbols: false }, [{ text: "QP1238", words: [words[0], { ...words[1], symbols: [MIN_SYMBOL_CONFIDENCE - 1] }] }]), []);
});

test("code validates optional rules and bounded literal ends", () => {
  const code = (prefix = "", suffix = "", length = "", letters = false, numbers = false, symbols = false) =>
    buildPattern({ kind: "code", prefix, suffix, length, letters, numbers, symbols });
  assert.deepEqual(code("", "", "10"), { ok: false, error: "rule" });
  assert.deepEqual(code(), { ok: false, error: "rule" });
  assert.deepEqual(code("Q!"), { ok: false, error: "prefix" });
  assert.deepEqual(code("", "x!"), { ok: false, error: "suffix" });
  assert.deepEqual(code("A."), { ok: false, error: "prefix" });
  assert.deepEqual(code("", "A."), { ok: false, error: "suffix" });
  assert.deepEqual(code("A-_/", "", ""), { ok: true, pattern: { kind: "code", prefix: "A-_/", letters: false, numbers: false, symbols: false } });
  assert.deepEqual(code("Q".repeat(17)), { ok: false, error: "prefix" });
  assert.deepEqual(code("", "X".repeat(17)), { ok: false, error: "suffix" });
  assert.deepEqual(code("QP", "-X", "3"), { ok: false, error: "length" });
  assert.deepEqual(code("AB", "BC", "4"), { ok: false, error: "length" });
  assert.deepEqual(code("", "BC", "2"), { ok: false, error: "length" });
  assert.deepEqual(code("QP", "9", "4"), { ok: true, pattern: { kind: "code", prefix: "QP", suffix: "9", length: 4, letters: false, numbers: false, symbols: false } });
  assert.deepEqual(code("", "-X"), { ok: true, pattern: { kind: "code", suffix: "-X", letters: false, numbers: false, symbols: false } });
  assert.deepEqual(code("", "", "10", true, true, true), { ok: true, pattern: { kind: "code", length: 10, letters: true, numbers: true, symbols: true } });
  assert.deepEqual(code("", "", "10", true, false, true), { ok: true, pattern: { kind: "code", length: 10, letters: true, numbers: false, symbols: true } });
});

test("contains validates like literal ends and counts as a rule", () => {
  const code = (contains: string) => buildPattern({ kind: "code", prefix: "", contains, suffix: "", length: "", letters: false, numbers: false, symbols: false });
  assert.deepEqual(code("AB"), { ok: true, pattern: { kind: "code", contains: "AB", letters: false, numbers: false, symbols: false } });
  assert.deepEqual(code(" A-_/ "), { ok: true, pattern: { kind: "code", contains: "A-_/", letters: false, numbers: false, symbols: false } });
  assert.deepEqual(code("A!"), { ok: false, error: "contains" });
  assert.deepEqual(code("A".repeat(17)), { ok: false, error: "contains" });
});

test("contains matches raw text, including overlap with a literal end", () => {
  const values = (pattern: Pattern, ...texts: string[]) => findMatches(pattern, [line(...texts.map((text, i) => [text, i * 200] as [string, number]))]).map((m) => m.value);
  const base = { kind: "code", letters: false, numbers: false, symbols: false } as const;
  assert.deepEqual(values({ ...base, contains: "12" }, "AB12CD", "12XY", "ABCD"), ["AB12CD", "12XY"]);
  assert.deepEqual(values({ ...base, contains: "Ab" }, "12Ab34", "12ab34"), ["12Ab34"]);
  assert.deepEqual(values({ ...base, prefix: "QP1", contains: "P1" }, "QP123"), ["QP123"]);
  assert.deepEqual(values({ ...base, suffix: "12", contains: "12" }, "AB12"), ["AB12"]);
});

test("contains exempts one occurrence from character rules and normalization", () => {
  const values = (pattern: Pattern, ...texts: string[]) => findMatches(pattern, [line(...texts.map((text, i) => [text, i * 200] as [string, number]))]).map((m) => m.value);
  const numbers = { kind: "code", contains: "AB", letters: false, numbers: true, symbols: false } as const;
  assert.deepEqual(values(numbers, "12AB34", "12CD34", "12ABAB34"), ["12AB34"]);
  assert.deepEqual(values({ ...numbers, contains: "O2" }, "12O2B5"), ["12O285"]);
  assert.deepEqual(values({ ...numbers, prefix: "QP1", contains: "P1" }, "QP123"), ["QP123"]);
  assert.deepEqual(values({ ...numbers, prefix: "AB", contains: "AB" }, "AB12AB34"), ["AB12AB34"]);
});

test("code character rules check only the middle", () => {
  const values = (pattern: Pattern, text: string) => findMatches(pattern, [line([text, 0])]).map((match) => match.value);
  assert.deepEqual(values({ kind: "code", prefix: "SN", letters: false, numbers: true, symbols: false }, "SN12345"), ["SN12345"]);
  assert.deepEqual(values({ kind: "code", prefix: "INV2024", letters: true, numbers: false, symbols: false }, "INV2024ABC"), ["INV2024ABC"]);
  assert.deepEqual(values({ kind: "code", prefix: "AB", suffix: "12", letters: true, numbers: true, symbols: true }, "ABA1-212"), ["ABA1-212"]);
  assert.deepEqual(values({ kind: "code", prefix: "SN", letters: false, numbers: true, symbols: true }, "SN12A"), []);
});

test("code requires letters and numbers but only allows symbols", () => {
  const matches = (pattern: Pattern, value: string) => findMatches(pattern, [line([value, 0])]).map((match) => match.value);
  const both = { kind: "code", letters: true, numbers: true, symbols: false } as const;
  const all = { ...both, symbols: true };
  assert.deepEqual(matches(all, "EXAMPLE_1234(ABC)"), ["EXAMPLE_1234(ABC)"]);
  assert.deepEqual(matches(both, "EXAMPLE_1234(ABC)"), []);
  assert.deepEqual(matches(both, "AB12CD"), ["AB12CD"]);
  assert.deepEqual(matches(all, "AB12CD"), ["AB12CD"]);
  assert.deepEqual(matches({ kind: "code", letters: false, numbers: true, symbols: true }, "1234-5678"), ["1234-5678"]);
  assert.deepEqual(matches({ kind: "code", letters: false, numbers: true, symbols: true }, "12345678"), ["12345678"]);
  assert.deepEqual(matches({ kind: "code", letters: false, numbers: false, symbols: true }, "AB12"), []);
  assert.deepEqual(matches({ kind: "code", letters: false, numbers: false, symbols: true }, "_-"), ["_-"]);
  assert.deepEqual(matches({ ...all, length: 17 }, "EXAMPLE_1234(ABC)"), ["EXAMPLE_1234(ABC)"]);
  assert.deepEqual(matches({ ...all, length: 16 }, "EXAMPLE_1234(ABC)"), []);
});

test("code normalizes digit lookalikes only without letters", () => {
  const matches = (pattern: Pattern, value: string) => findMatches(pattern, [line([value, 0])]).map((match) => match.value);
  assert.deepEqual(matches({ kind: "code", prefix: "SN", letters: false, numbers: true, symbols: false }, "SN12O"), ["SN120"]);
  assert.deepEqual(matches({ kind: "code", prefix: "SN", letters: true, numbers: true, symbols: false }, "SN12O"), ["SN12O"]);
  assert.deepEqual(matches({ kind: "code", prefix: "O2", suffix: "OB", letters: false, numbers: false, symbols: false }, "O205BOB"), ["O2058OB"]);
});

test("code requires a non-empty middle after literal ends", () => {
  const values = (pattern: Pattern, text: string) => findMatches(pattern, [line([text, 0])]).map((match) => match.value);
  assert.deepEqual(values({ kind: "code", prefix: "AB", suffix: "BC", letters: false, numbers: false, symbols: false }, "ABC"), []);
  assert.deepEqual(values({ kind: "code", prefix: "AB", suffix: "BC", letters: false, numbers: false, symbols: false }, "ABXBC"), ["ABXBC"]);
  assert.deepEqual(values({ kind: "code", suffix: "S", letters: false, numbers: false, symbols: false }, "S"), []);
});

test("code preserves letters in selected middles", () => {
  const values = (pattern: Pattern, text: string) => findMatches(pattern, [line([text, 0])]).map((match) => match.value);
  assert.deepEqual(values({ kind: "code", letters: true, numbers: true, symbols: true }, "X-12B"), ["X-12B"]);
  assert.deepEqual(values({ kind: "code", prefix: "A-", letters: true, numbers: true, symbols: false }, "A-X12B"), ["A-X12B"]);
  assert.deepEqual(values({ kind: "code", prefix: "INV2024", letters: true, numbers: false, symbols: false }, "INV2024BI"), ["INV2024BI"]);
});

test("code matches ends, combined rules, character rules and literal case", () => {
  const values = (pattern: Pattern, ...texts: string[]) => findMatches(pattern, [line(...texts.map((text, i) => [text, i * 200] as [string, number]))]).map((m) => m.value);
  assert.deepEqual(values({ kind: "code", prefix: "QP", letters: false, numbers: false, symbols: false }, "QP123", "qp123"), ["QP123"]);
  assert.deepEqual(values({ kind: "code", suffix: "-X", letters: false, numbers: false, symbols: false }, "ABC-X.", "ABC-x"), ["ABC-X"]);
  assert.deepEqual(values({ kind: "code", prefix: "QP", suffix: "9", letters: false, numbers: false, symbols: false }, "QP129", "QP128"), ["QP129"]);
  assert.deepEqual(values({ kind: "code", length: 10, letters: true, numbers: true, symbols: false }, "AB12CD34EF", "ABCDEFGHIJ", "1234567890"), ["AB12CD34EF"]);
  assert.deepEqual(values({ kind: "code", length: 10, letters: true, numbers: false, symbols: false }, "ABCDEFGHIJ", "AB12"), ["ABCDEFGHIJ"]);
  assert.deepEqual(values({ kind: "code", length: 10, letters: true, numbers: false, symbols: true }, "AB-CD.EFGH"), ["AB-CD.EFGH"]);
  assert.deepEqual(values({ kind: "code", letters: true, numbers: true, symbols: true }, "AB-12_CD", "AB(12)"), ["AB-12_CD", "AB(12)"]);
  assert.deepEqual(values({ kind: "code", suffix: "99", letters: false, numbers: true, symbols: true }, "12-99", "AB99", "12-98"), ["12-99"]);
  assert.deepEqual(values({ kind: "code", suffix: "99", letters: false, numbers: true, symbols: false }, "12O99"), ["12099"]);
  assert.deepEqual(values({ kind: "code", suffix: "OB", letters: false, numbers: false, symbols: false }, "12OB", "12O8"), ["12OB"]);
  assert.deepEqual(values({ kind: "code", prefix: "QP", suffix: "OB", letters: false, numbers: false, symbols: false }, "QP05BOB"), ["QP058OB"]);
});

test("code labels and targets compose every rule class", () => {
  const cases: [Pattern, string, string][] = [
    [{ kind: "code", prefix: "QP", letters: false, numbers: false, symbols: false }, "Starts QP", "codes starting with QP"],
    [{ kind: "code", suffix: "-X", letters: false, numbers: false, symbols: false }, "Ends -X", "codes ending with -X"],
    [{ kind: "code", length: 10, letters: true, numbers: true, symbols: true }, "10 chars, Letters + numbers + symbols", "10-character codes with letters and numbers (symbols allowed)"],
    [{ kind: "code", letters: true, numbers: false, symbols: true }, "Letters + symbols", "codes with letters (symbols allowed)"],
    [{ kind: "code", length: 10, letters: true, numbers: false, symbols: true }, "10 chars, Letters + symbols", "10-character codes with letters (symbols allowed)"],
    [{ kind: "code", prefix: "QP", length: 12, letters: false, numbers: false, symbols: false }, "Starts QP, 12 chars", "12-character codes starting with QP"],
    [{ kind: "code", prefix: "QP", suffix: "9", letters: false, numbers: false, symbols: false }, "Starts QP, Ends 9", "codes starting with QP and ending with 9"],
    [{ kind: "code", suffix: "99", letters: false, numbers: true, symbols: true }, "Ends 99, Numbers + symbols", "codes with numbers (symbols allowed) ending with 99"],
    [{ kind: "code", prefix: "QP", suffix: "9", length: 12, letters: true, numbers: true, symbols: true }, "Starts QP, Ends 9, 12 chars, Letters + numbers + symbols", "12-character codes with letters and numbers (symbols allowed) starting with QP and ending with 9"],
    [{ kind: "code", letters: true, numbers: false, symbols: false }, "Letters", "codes with letters"],
    [{ kind: "code", letters: false, numbers: true, symbols: false }, "Numbers", "codes with numbers"],
    [{ kind: "code", letters: false, numbers: false, symbols: true }, "Symbols", "codes with symbols only"],
    [{ kind: "code", letters: true, numbers: true, symbols: false }, "Letters + numbers", "codes with letters and numbers"],
    [{ kind: "code", letters: false, numbers: true, symbols: true }, "Numbers + symbols", "codes with numbers (symbols allowed)"],
    [{ kind: "code", prefix: "SN", letters: false, numbers: true, symbols: false }, "Starts SN, Numbers", "codes starting with SN with numbers"],
  ];
  for (const [pattern, label, target] of cases) {
    assert.equal(patternLabel(pattern), label);
    assert.equal(patternTarget(pattern), target);
  }
});

test("code switch summary covers every state", () => {
  const cases = [
    [false, false, false, "Matches any characters."],
    [false, false, true, "Symbols only."],
    [true, false, false, "Letters only."],
    [false, true, false, "Numbers only."],
    [true, true, false, "Letters and numbers, at least one of each."],
    [true, false, true, "Letters, symbols allowed."],
    [false, true, true, "Numbers, symbols allowed."],
    [true, true, true, "Letters and numbers, at least one of each. Symbols allowed."],
  ] as const;
  for (const [letters, numbers, symbols, expected] of cases) {
    assert.equal(characterSummary({ letters, numbers, symbols }), expected);
  }
});

test("stored character classes migrate to booleans and reject invalid booleans", () => {
  for (const [chars, letters, numbers, symbols] of [
    ["any", false, false, false],
    ["alpha", true, false, true],
    ["digits", false, true, true],
    ["alnum", true, true, true],
  ] as const) {
    const migrated = parsePattern({ kind: "code", prefix: "SN", chars });
    assert.deepEqual(migrated, { kind: "code", prefix: "SN", letters, numbers, symbols });
    assert.equal(JSON.stringify(migrated).includes("chars"), false);
  }
  for (const [chars, value] of [["alpha", "SNA-B"], ["digits", "SN12-3"], ["alnum", "SNA1-B"]] as const) {
    const migrated = parsePattern({ kind: "code", prefix: "SN", chars });
    assert.ok(migrated);
    assert.deepEqual(findMatches(migrated, [line([value, 0])]).map((match) => match.value), [value]);
  }
  const oldAlnum = parsePattern({ kind: "code", chars: "alnum" });
  assert.ok(oldAlnum);
  for (const value of ["AB12", "EX-12"]) {
    assert.deepEqual(findMatches(oldAlnum, [line([value, 0])]).map((match) => match.value), [value]);
  }
  assert.equal(parsePattern({ kind: "code", prefix: "SN", letters: true, numbers: false, symbols: "false" }), null);
  assert.equal(parsePattern({ kind: "code", prefix: "SN", letters: true, numbers: false }), null);
  assert.equal(parsePattern({ kind: "code", prefix: "SN", chars: "any", letters: "true" }), null);
});

test("stored starts migrate to code and dedupe alongside new code", () => {
  const old = { kind: "starts", letters: "QP", length: 11 };
  const code = { kind: "code", prefix: "QP", length: 11, letters: false, numbers: false, symbols: false };
  assert.deepEqual(parsePattern(old), code);
  assert.deepEqual(parseStore(JSON.stringify({ recent: [old, code], last: old })), { recent: [code], last: code });
  const longOld = { kind: "starts", letters: "Q".repeat(20), length: 21 };
  assert.equal(parsePattern(longOld), null);
  assert.equal(parsePattern({ kind: "code", prefix: longOld.letters, length: 21, letters: false, numbers: false, symbols: false }), null);
  assert.deepEqual(parseStore(JSON.stringify({ recent: [longOld, old], last: longOld })), { recent: [code], last: null });
  assert.equal(parsePattern({ ...code, symbols: "bad" }), null);
  assert.deepEqual(parsePattern({ kind: "code", letters: true, numbers: false, symbols: true }), { kind: "code", letters: true, numbers: false, symbols: true });
});

test("code keeps trimmed literal start and validates length", () => {
  assert.deepEqual(buildPattern({ kind: "code", prefix: " Qp1 ", suffix: "", length: "", letters: false, numbers: false, symbols: false }), { ok: true, pattern: { kind: "code", prefix: "Qp1", letters: false, numbers: false, symbols: false } });
  assert.deepEqual(buildPattern({ kind: "code", prefix: "QP", suffix: "", length: "65", letters: false, numbers: false, symbols: false }), { ok: false, error: "range" });
  assert.deepEqual(buildPattern({ kind: "code", prefix: "QP", suffix: "", length: "4.5", letters: false, numbers: false, symbols: false }), { ok: false, error: "range" });
  assert.deepEqual(buildPattern({ kind: "code", prefix: "QP", suffix: "", length: "2", letters: false, numbers: false, symbols: false }), { ok: false, error: "length" });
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
  const matches = findMatches({ kind: "code", prefix: "QP", letters: false, numbers: false, symbols: false }, lines);
  assert.deepEqual(matches.map((m) => m.value), ["QP123456785"]);
  assert.deepEqual(matches[0].bbox, lines[0].words[1].bbox);
});

test("starts-with matches words with the exact-case prefix and a suffix", () => {
  const lines = [line(["thisexample", 0], ["Thisexample", 150], ["This", 300])];
  assert.deepEqual(findMatches({ kind: "code", prefix: "This", letters: false, numbers: false, symbols: false }, lines).map((m) => m.value), ["Thisexample"]);
});

test("starts-with keeps internal punctuation and trims sentence wrappers", () => {
  const pattern = { kind: "code", prefix: "EXAMPLE", letters: false, numbers: false, symbols: false } as const;
  for (const [input, expected] of [
    ["EXAMPLE1234.567", "EXAMPLE1234.567"],
    ["EXAMPLE-1234-5678-0", "EXAMPLE-1234-5678-0"],
    ["EXAMPLE_1234(ABC)", "EXAMPLE_1234(ABC)"],
    ["EXAMPLE12.", "EXAMPLE12"],
    ["(EXAMPLE-12)", "EXAMPLE-12"],
    ["EXAMPLE/12/AB", "EXAMPLE/12/AB"],
    ["“EXAMPLE-12]!”", "EXAMPLE-12"],
    ["[EXAMPLE-12", "EXAMPLE-12"],
    ["(EXAMPLE-12]", "EXAMPLE-12"],
    ["[EXAMPLE_1234(ABC)]", "EXAMPLE_1234(ABC)"],
    ["EXAMPLE(12))", "EXAMPLE(12)"],
    ["EXAMPLE/", "EXAMPLE/"],
  ]) {
    assert.deepEqual(findMatches(pattern, [line([input, 0])]).map((m) => m.value), [expected], input);
  }
});

test("starts-with counts separators toward total length", () => {
  const lines = [line(["EXAMPLE/12/AB.", 0], ["EXAMPLE12AB", 200])];
  const matches = findMatches({ kind: "code", prefix: "EXAMPLE", length: 13, letters: false, numbers: false, symbols: false }, lines);
  assert.deepEqual(matches.map((m) => m.value), ["EXAMPLE/12/AB"]);
});

test("starts-with normalizes each eligible run and preserves separators", () => {
  const lines = [line(["EXAMPLE-O5B", 0], ["EXAMPLE/O5B-SB_12A(I2)", 200])];
  const matches = findMatches({ kind: "code", prefix: "EXAMPLE", letters: false, numbers: false, symbols: false }, lines);
  assert.deepEqual(matches.map((m) => m.value), ["EXAMPLE-058", "EXAMPLE/058-SB_12A(12)"]);
});

test("starts-with uses line whitespace and unions split word boxes for nearest selection", () => {
  const lines = [{
    ...line(["EXAMPLE", 0], ["-12", 70], ["/AB", 100], ["EXAMPLE99", 150]),
    text: "EXAMPLE-12/AB EXAMPLE99\n",
  }];
  const matches = findMatches({ kind: "code", prefix: "EXAMPLE", letters: false, numbers: false, symbols: false }, lines);
  assert.deepEqual(matches, [
    { value: "EXAMPLE-12/AB", bbox: box(0, 0, 130, 20) },
    { value: "EXAMPLE99", bbox: box(150, 0, 240, 20) },
  ]);
  assert.equal(pickNearest(matches, 125, 10)?.value, "EXAMPLE-12/AB");
});

test("starts-with respects the whole word's length", () => {
  const lines = [line(["QP123", 0], ["QP123456789", 100], ["QP1234567890", 250])];
  assert.deepEqual(findMatches({ kind: "code", prefix: "QP", length: 11, letters: false, numbers: false, symbols: false }, lines).map((m) => m.value), ["QP123456789"]);
});

test("starts-with normalizes suffixes with digits and only digit lookalikes", () => {
  const matches = findMatches({ kind: "code", prefix: "QP", letters: false, numbers: false, symbols: false }, [
    line(["QP05B", 0], ["QPOSB", 100], ["QP12A", 200]),
  ]);
  assert.deepEqual(matches.map((match) => match.value), ["QP058", "QPOSB", "QP12A"]);
});

test("starts-with preserves digit lookalikes in an alphanumeric prefix", () => {
  const matches = findMatches({ kind: "code", prefix: "O2", letters: false, numbers: false, symbols: false }, [line(["O205B", 0], ["O2B", 100])]);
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
  const contains = { kind: "code", contains: "AB", letters: false, numbers: false, symbols: false } as const;
  assert.deepEqual(parsePattern(contains), contains);
  assert.deepEqual(parseStore(JSON.stringify({ recent: [contains], last: contains })), { recent: [contains], last: contains });
  assert.equal(parsePattern({ ...contains, contains: "A!" }), null);
  assert.equal(parsePattern({ ...contains, contains: " AB" }), null);
  assert.equal(parsePattern({ ...contains, contains: 12 }), null);
  assert.deepEqual(parsePattern({ kind: "code", prefix: "QP", letters: false, numbers: false, symbols: false }), { kind: "code", prefix: "QP", letters: false, numbers: false, symbols: false });
  assert.deepEqual(parsePattern({ kind: "code", prefix: "QP", length: 11, letters: false, numbers: false, symbols: false }), { kind: "code", prefix: "QP", length: 11, letters: false, numbers: false, symbols: false });
  assert.deepEqual(parsePattern({ kind: "starts", letters: "Qp1" }), { kind: "code", prefix: "Qp1", letters: false, numbers: false, symbols: false });
  assert.equal(parsePattern({ kind: "starts", letters: "Q-1" }), null);
  assert.equal(parsePattern({ kind: "code", prefix: "QP", length: 2, letters: false, numbers: false, symbols: false }), null);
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
  assert.notEqual(patternKey({ kind: "code", prefix: "QP", letters: false, numbers: false, symbols: false }), patternKey({ kind: "code", prefix: "QP", length: 11, letters: false, numbers: false, symbols: false }));
  assert.notEqual(patternKey({ kind: "code", prefix: "QP", letters: false, numbers: false, symbols: false }), patternKey({ kind: "code", prefix: "QP", contains: "12", letters: false, numbers: false, symbols: false }));
});

test("patternTarget phrases each pattern to follow 'Looking for'", () => {
  assert.equal(patternLabel({ kind: "code", contains: "12", letters: false, numbers: false, symbols: false }), "Contains 12");
  assert.equal(patternTarget({ kind: "code", contains: "12", letters: false, numbers: false, symbols: false }), "codes containing 12");
  assert.equal(patternTarget({ kind: "code", prefix: "QP", contains: "12", letters: false, numbers: true, symbols: false }), "codes starting with QP containing 12 with numbers");
  assert.equal(patternTarget({ kind: "code", contains: "12", suffix: "-X", letters: false, numbers: true, symbols: false }), "codes with numbers containing 12 ending with -X");
  assert.equal(patternLabel({ kind: "code", prefix: "QP", contains: "12", suffix: "-X", length: 10, letters: true, numbers: true, symbols: false }), "Starts QP, Contains 12, Ends -X, 10 chars, Letters + numbers");
  assert.equal(patternTarget({ kind: "code", prefix: "QP", contains: "12", suffix: "-X", length: 10, letters: false, numbers: false, symbols: false }), "10-character codes starting with QP containing 12 ending with -X");
  assert.equal(patternTarget({ kind: "code", prefix: "QP", letters: false, numbers: false, symbols: false }), "codes starting with QP");
  assert.equal(patternTarget({ kind: "code", prefix: "QP", length: 12, letters: false, numbers: false, symbols: false }), "12-character codes starting with QP");
  assert.equal(patternTarget({ kind: "digits", count: 9 }), "9-digit numbers");
  assert.equal(patternTarget({ kind: "custom", source: "INV-[0-9]{6}" }), "text matching INV-[0-9]{6}");
});
