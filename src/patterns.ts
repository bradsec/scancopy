// Text-mode match patterns. Pure logic only: no DOM, so node:test can load it.

import { S } from "./strings.ts";

type CharacterKinds = { letters: boolean; numbers: boolean; symbols: boolean };

export type Pattern =
  | ({ kind: "code"; prefix?: string; contains?: string; suffix?: string; length?: number } & CharacterKinds)
  | { kind: "digits"; count: number }
  | { kind: "custom"; source: string };

export type PatternInput =
  | ({ kind: "code"; prefix: string; contains?: string; suffix: string; length: string } & CharacterKinds)
  | { kind: "digits"; count: string }
  | { kind: "custom"; source: string };

export type PatternError =
  | "prefix"
  | "contains"
  | "suffix"
  | "rule"
  | "digits"
  | "length"
  | "range"
  | "regex-empty"
  | "regex-invalid"
  | "regex-broad";

export type BuildResult = { ok: true; pattern: Pattern } | { ok: false; error: PatternError };

export interface Bbox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OcrWord {
  text: string;
  bbox: Bbox;
  confidence: number;
  symbols?: number[];
}

export interface OcrLine {
  text?: string;
  words: OcrWord[];
}

export interface TextMatch {
  value: string;
  bbox: Bbox;
}

export const LENGTH_MIN = 1;
export const LENGTH_MAX = 64;
export const RECENT_CAP = 8;
const REGEX_MAX = 200;
export const MIN_WORD_CONFIDENCE = 70;
export const MIN_SYMBOL_CONFIDENCE = 60;

const DIGIT_LOOKALIKES: Record<string, string> = { O: "0", I: "1", l: "1", S: "5", B: "8" };
const OPENING_BRACKETS: Partial<Record<string, string>> = { ")": "(", "]": "[", "}": "{" };

function parseLength(raw: string): number | null {
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return null;
  return Number(text);
}

function inRange(n: number): boolean {
  return Number.isInteger(n) && n >= LENGTH_MIN && n <= LENGTH_MAX;
}

// A pattern that matches nothing useful would freeze on the first word it
// sees, so reject anything that matches empty text or any single character.
function regexProblem(source: string): PatternError | null {
  let regex: RegExp;
  try {
    regex = new RegExp(source);
  } catch {
    return "regex-invalid";
  }
  for (const probe of ["", "a", "Z", "7", " ", "-"]) {
    const match = regex.exec(probe);
    if (match && match[0] === "") return "regex-broad";
  }
  if (["a", "Z", "7"].every((probe) => regex.test(probe))) return "regex-broad";
  return null;
}

export function buildPattern(input: PatternInput): BuildResult {
  if (input.kind === "code") {
    const prefix = input.prefix.trim();
    const contains = input.contains?.trim() ?? "";
    const suffix = input.suffix.trim();
    if (prefix && (!/^[A-Za-z0-9_/-]{1,16}$/.test(prefix))) return { ok: false, error: "prefix" };
    if (contains && (!/^[A-Za-z0-9_/-]{1,16}$/.test(contains))) return { ok: false, error: "contains" };
    if (suffix && (!/^[A-Za-z0-9_/-]{1,16}$/.test(suffix))) return { ok: false, error: "suffix" };
    const length = input.length.trim() === "" ? undefined : parseLength(input.length);
    if (length === null || (length !== undefined && !inRange(length))) return { ok: false, error: "range" };
    if (length !== undefined && (prefix || suffix) && length <= prefix.length + suffix.length) return { ok: false, error: "length" };
    if (!prefix && !contains && !suffix && !input.letters && !input.numbers && !input.symbols) return { ok: false, error: "rule" };
    return { ok: true, pattern: { kind: "code", ...(prefix && { prefix }), ...(contains && { contains }), ...(suffix && { suffix }), ...(length !== undefined && { length }), letters: input.letters, numbers: input.numbers, symbols: input.symbols } };
  }
  if (input.kind === "digits") {
    const text = input.count.trim();
    if (text === "" || !/^\d+(\.\d*)?$/.test(text)) return { ok: false, error: "digits" };
    const count = Number(text);
    if (!inRange(count)) return { ok: false, error: "range" };
    return { ok: true, pattern: { kind: "digits", count } };
  }
  const source = input.source.trim();
  if (source === "") return { ok: false, error: "regex-empty" };
  if (source.length > REGEX_MAX) return { ok: false, error: "regex-invalid" };
  const problem = regexProblem(source);
  if (problem) return { ok: false, error: problem };
  return { ok: true, pattern: { kind: "custom", source } };
}

// What the scanner is looking for, phrased to follow "Looking for".
export function patternTarget(pattern: Pattern): string {
  switch (pattern.kind) {
    case "code": {
      const ends = [pattern.prefix && S.PATTERN_TARGET_STARTING(pattern.prefix), pattern.contains && S.PATTERN_TARGET_CONTAINING(pattern.contains), pattern.suffix && S.PATTERN_TARGET_ENDING(pattern.suffix)].filter(Boolean).join(pattern.contains ? " " : " and ");
      const kinds = [pattern.letters && "letters", pattern.numbers && "numbers"].filter(Boolean);
      const type = kinds.length ? `with ${kinds.join(" and ")}${pattern.symbols ? " (symbols allowed)" : ""}` : pattern.symbols ? "with symbols only" : "";
      const details = pattern.prefix && !pattern.suffix ? [ends, type] : [type, ends];
      return `${pattern.length ? S.PATTERN_TARGET_LENGTH(pattern.length) : ""}${S.PATTERN_TARGET_CODES}${details.filter(Boolean).map((detail) => ` ${detail}`).join("")}`;
    }
    case "digits":
      return S.PATTERN_TARGET_DIGITS(pattern.count);
    case "custom":
      return S.PATTERN_TARGET_CUSTOM(pattern.source);
  }
}

export function characterSummary({ letters, numbers, symbols }: CharacterKinds): string {
  if (letters && numbers) return symbols ? S.PATTERN_CHARS_SUMMARY_ALL : S.PATTERN_CHARS_SUMMARY_LETTERS_NUMBERS;
  if (letters) return symbols ? S.PATTERN_CHARS_SUMMARY_LETTERS_SYMBOLS : S.PATTERN_CHARS_SUMMARY_LETTERS;
  if (numbers) return symbols ? S.PATTERN_CHARS_SUMMARY_NUMBERS_SYMBOLS : S.PATTERN_CHARS_SUMMARY_NUMBERS;
  return symbols ? S.PATTERN_CHARS_SUMMARY_SYMBOLS : S.PATTERN_CHARS_SUMMARY_ANY;
}

export function patternLabel(pattern: Pattern): string {
  switch (pattern.kind) {
    case "code":
      return [
        pattern.prefix && S.PATTERN_LABEL_START(pattern.prefix),
        pattern.contains && S.PATTERN_LABEL_CONTAINS(pattern.contains),
        pattern.suffix && S.PATTERN_LABEL_END(pattern.suffix),
        pattern.length && S.PATTERN_LABEL_LENGTH(pattern.length),
        [pattern.letters && S.PATTERN_CHARS_LETTERS, pattern.numbers && S.PATTERN_CHARS_NUMBERS.toLowerCase(), pattern.symbols && S.PATTERN_CHARS_SYMBOLS.toLowerCase()].filter(Boolean).join(" + ").replace(/^./, (ch) => ch.toUpperCase()),
      ].filter(Boolean).join(", ");
    case "digits":
      return S.PATTERN_LABEL_DIGITS(pattern.count);
    case "custom":
      return S.PATTERN_LABEL_CUSTOM(pattern.source);
  }
}

export function patternKey(pattern: Pattern): string {
  switch (pattern.kind) {
    case "code":
      return `code:${pattern.prefix ?? ""}:${pattern.contains ?? ""}:${pattern.suffix ?? ""}:${pattern.length ?? ""}:${Number(pattern.letters)}${Number(pattern.numbers)}${Number(pattern.symbols)}`;
    case "digits":
      return `digits:${pattern.count}`;
    case "custom":
      return `custom:${pattern.source}`;
  }
}

// OCR often reads digits as look-alike letters. Only rewrite a run that is
// already a number with look-alikes mixed in, never a run of plain letters.
export function normalizeDigits(run: string): string {
  if (!/^[0-9OIlSB]+$/.test(run) || !/[0-9]/.test(run)) return run;
  return run.replace(/[OIlSB]/g, (ch) => DIGIT_LOOKALIKES[ch]);
}

function trimSentencePunctuation(text: string): string {
  return text.replace(/^[.,;:!?'"‘’“”]+|[.,;:!?'"‘’“”]+$/g, "");
}

function trimChunk(chunk: string): string {
  let token = trimSentencePunctuation(chunk);
  const closer = token.at(-1);
  const opener = closer && OPENING_BRACKETS[closer];
  if (opener) {
    // Find the opener for the final bracket, accounting for nested pairs.
    let depth = 1;
    for (let i = token.length - 2; i >= 0; i--) {
      if (token[i] === closer) depth++;
      if (token[i] === opener) depth--;
      if (depth === 0) {
        if (i === 0) token = token.slice(1, -1);
        break;
      }
    }
    if (depth > 0) token = token.slice(0, -1);
  }
  const first = token[0];
  if (first && ["(", "[", "{"].includes(first)) {
    const matching = Object.entries(OPENING_BRACKETS).find(([, open]) => open === first)?.[0];
    if (matching && [...token].filter((ch) => ch === first).length > [...token].filter((ch) => ch === matching).length) token = token.slice(1);
  }
  return trimSentencePunctuation(token);
}

function matchChunk(pattern: Exclude<Pattern, { kind: "custom" }>, chunk: string): string | null {
  const token = trimChunk(chunk);
  if (pattern.kind === "digits") {
    const value = normalizeDigits(token);
    return value.length === pattern.count && /^[0-9]+$/.test(value) ? value : null;
  }
  const prefix = pattern.prefix ?? "";
  const contains = pattern.contains ?? "";
  const suffix = pattern.suffix ?? "";
  if (!token.startsWith(prefix) || !token.endsWith(suffix) || ((prefix || suffix) && token.length <= prefix.length + suffix.length)) return null;
  const containsAt = contains ? token.indexOf(contains) : -1;
  if (contains && containsAt < 0) return null;
  if (pattern.length !== undefined && [...token].length !== pattern.length) return null;
  const rawMiddle = token.slice(prefix.length, suffix ? -suffix.length : undefined);
  const containsInMiddle = contains ? rawMiddle.indexOf(contains) : -1;
  const normalize = (text: string) => text.replace(/[A-Za-z0-9]+/g, normalizeDigits);
  const protectedStart = containsInMiddle >= 0 ? containsInMiddle : Math.max(0, containsAt - prefix.length);
  const protectedEnd = containsInMiddle >= 0 ? containsInMiddle + contains.length : Math.min(rawMiddle.length, containsAt + contains.length - prefix.length);
  const middle = (!pattern.letters && pattern.numbers || !pattern.letters && !pattern.numbers && !pattern.symbols)
    ? contains && protectedEnd > protectedStart
      ? normalize(rawMiddle.slice(0, protectedStart)) + rawMiddle.slice(protectedStart, protectedEnd) + normalize(rawMiddle.slice(protectedEnd))
      : normalize(rawMiddle)
    : rawMiddle;
  const value = prefix + middle + suffix;
  if (pattern.letters || pattern.numbers || pattern.symbols) {
    const symbol = /[^A-Za-z0-9\s]/;
    const checkedMiddle = containsInMiddle >= 0 ? middle.slice(0, containsInMiddle) + middle.slice(containsInMiddle + contains.length) : middle;
    if (!middle || /\s/.test(checkedMiddle) || (pattern.letters && !/[A-Za-z]/.test(checkedMiddle)) || (pattern.numbers && !/[0-9]/.test(checkedMiddle))) return null;
    if ((!pattern.letters && /[A-Za-z]/.test(checkedMiddle)) || (!pattern.numbers && /[0-9]/.test(checkedMiddle)) || (!pattern.symbols && symbol.test(checkedMiddle))) return null;
  }
  return value;
}

function union(boxes: Bbox[]): Bbox {
  return {
    x0: Math.min(...boxes.map((b) => b.x0)),
    y0: Math.min(...boxes.map((b) => b.y0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    y1: Math.max(...boxes.map((b) => b.y1)),
  };
}

interface WordSpan {
  start: number;
  end: number;
  word: OcrWord;
}

function joinWords(line: OcrLine): { text: string; spans: WordSpan[] } {
  const spans: WordSpan[] = [];
  let text = "";
  for (const word of line.words) {
    const value = word.text.trim();
    if (!value) continue;
    if (text) text += " ";
    spans.push({ start: text.length, end: text.length + value.length, word });
    text += value;
  }
  return { text, spans };
}

function locateWords(line: OcrLine): { text: string; spans: WordSpan[] } {
  const { text } = line;
  if (text === undefined) return joinWords(line);
  const spans: WordSpan[] = [];
  let end = 0;
  for (const word of line.words) {
    const value = word.text.trim();
    if (!value) continue;
    const start = text.indexOf(value, end);
    if (start < 0 || text.slice(end, start).trim()) return joinWords(line);
    end = start + value.length;
    spans.push({ start, end, word });
  }
  return text.slice(end).trim() ? joinWords(line) : { text, spans };
}

function wordsForSpan(spans: WordSpan[], start: number, end: number): OcrWord[] {
  return spans.filter((span) => span.start < end && span.end > start).map((span) => span.word);
}

export function confidentWords(words: OcrWord[]): boolean {
  return words.length > 0 && words.every((word) =>
    word.confidence >= MIN_WORD_CONFIDENCE &&
    (word.symbols?.every((confidence) => confidence >= MIN_SYMBOL_CONFIDENCE) ?? true));
}

// Custom patterns may span words, so they run on each line's text with
// single spaces between words and map the match back to the words it covers.
function matchLine(source: string, line: OcrLine): TextMatch[] {
  const { text, spans } = joinWords(line);
  const found: TextMatch[] = [];
  for (const match of text.matchAll(new RegExp(source, "g"))) {
    if (!match[0]) continue;
    const start = match.index;
    const end = start + match[0].length;
    const words = wordsForSpan(spans, start, end);
    if (confidentWords(words)) found.push({ value: match[0], bbox: union(words.map((word) => word.bbox)) });
  }
  return found;
}

export function findMatches(pattern: Pattern, lines: OcrLine[]): TextMatch[] {
  const found: TextMatch[] = [];
  for (const line of lines) {
    if (pattern.kind === "custom") {
      found.push(...matchLine(pattern.source, line));
      continue;
    }
    const { text, spans } = locateWords(line);
    for (const chunk of text.matchAll(/\S+/g)) {
      const value = matchChunk(pattern, chunk[0]);
      if (!value) continue;
      const words = wordsForSpan(spans, chunk.index, chunk.index + chunk[0].length);
      if (confidentWords(words)) found.push({ value, bbox: union(words.map((word) => word.bbox)) });
    }
  }
  return found;
}

export function pickNearest(matches: TextMatch[], cx: number, cy: number): TextMatch | null {
  let best: TextMatch | null = null;
  let bestDistance = Infinity;
  for (const match of matches) {
    const x = (match.bbox.x0 + match.bbox.x1) / 2 - cx;
    const y = (match.bbox.y0 + match.bbox.y1) / 2 - cy;
    const distance = x * x + y * y;
    if (distance < bestDistance) {
      best = match;
      bestDistance = distance;
    }
  }
  return best;
}

function legacyStart(letters: string, length: unknown): Pattern | null {
  if (!/^[A-Za-z0-9]{1,16}$/.test(letters)) return null;
  if (length !== undefined && (typeof length !== "number" || !inRange(length) || length <= letters.length)) return null;
  return { kind: "code", prefix: letters, ...(length !== undefined && { length }), letters: false, numbers: false, symbols: false };
}

export function parsePattern(item: unknown): Pattern | null {
  if (typeof item !== "object" || item === null) return null;
  const raw = item as Record<string, unknown>;
  let result: BuildResult;
  if (raw.kind === "starts" && typeof raw.letters === "string") {
    return legacyStart(raw.letters, raw.length);
  } else if (raw.kind === "code") {
    let kinds: CharacterKinds;
    if (typeof raw.chars === "string" && ["any", "alpha", "alnum", "digits"].includes(raw.chars) && raw.letters === undefined && raw.numbers === undefined && raw.symbols === undefined) {
      kinds = { letters: raw.chars === "alpha" || raw.chars === "alnum", numbers: raw.chars === "digits" || raw.chars === "alnum", symbols: raw.chars !== "any" };
    } else if (raw.chars === undefined && typeof raw.letters === "boolean" && typeof raw.numbers === "boolean" && typeof raw.symbols === "boolean") {
      kinds = { letters: raw.letters, numbers: raw.numbers, symbols: raw.symbols };
    } else return null;
    if ((raw.prefix !== undefined && typeof raw.prefix !== "string") || (raw.contains !== undefined && typeof raw.contains !== "string") || (raw.suffix !== undefined && typeof raw.suffix !== "string") || (raw.length !== undefined && typeof raw.length !== "number")) return null;
    const prefix = raw.prefix ?? "";
    const contains = raw.contains ?? "";
    const suffix = raw.suffix ?? "";
    if ((prefix && prefix !== prefix.trim()) || (contains && contains !== contains.trim()) || (suffix && suffix !== suffix.trim())) return null;
    result = buildPattern({ kind: "code", prefix: prefix as string, contains: contains as string, suffix: suffix as string, length: raw.length === undefined ? "" : String(raw.length), ...kinds });
  } else if (raw.kind === "digits" && typeof raw.count === "number") {
    result = buildPattern({ kind: "digits", count: String(raw.count) });
  } else if (raw.kind === "custom" && typeof raw.source === "string") {
    result = buildPattern({ kind: "custom", source: raw.source });
  } else {
    return null;
  }
  return result.ok ? result.pattern : null;
}

export function pushRecent(recent: readonly Pattern[], pattern: Pattern): Pattern[] {
  const key = patternKey(pattern);
  return [pattern, ...recent.filter((p) => patternKey(p) !== key)].slice(0, RECENT_CAP);
}

export interface PatternStoreData {
  recent: Pattern[];
  last: Pattern | null;
}

export function parseStore(raw: string | null): PatternStoreData {
  const empty: PatternStoreData = { recent: [], last: null };
  if (!raw) return empty;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return empty;
  }
  if (typeof parsed !== "object" || parsed === null) return empty;
  const data = parsed as Record<string, unknown>;
  const recent: Pattern[] = [];
  if (Array.isArray(data.recent)) {
    for (const item of data.recent) {
      const pattern = parsePattern(item);
      if (pattern && !recent.some((p) => patternKey(p) === patternKey(pattern))) recent.push(pattern);
      if (recent.length === RECENT_CAP) break;
    }
  }
  return { recent, last: parsePattern(data.last) };
}
