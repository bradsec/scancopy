// Text-mode match patterns. Pure logic only: no DOM, so node:test can load it.

import { S } from "./strings.ts";

export type Pattern =
  | { kind: "code"; prefix?: string; suffix?: string; length?: number; chars: "any" | "alpha" | "alnum" | "digits" }
  | { kind: "digits"; count: number }
  | { kind: "custom"; source: string };

export type PatternInput =
  | { kind: "code"; prefix: string; suffix: string; length: string; chars: "any" | "alpha" | "alnum" | "digits" }
  | { kind: "digits"; count: string }
  | { kind: "custom"; source: string };

export type PatternError =
  | "prefix"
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
    const suffix = input.suffix.trim();
    if (prefix && (!/^[A-Za-z0-9_/-]{1,16}$/.test(prefix))) return { ok: false, error: "prefix" };
    if (suffix && (!/^[A-Za-z0-9_/-]{1,16}$/.test(suffix))) return { ok: false, error: "suffix" };
    const length = input.length.trim() === "" ? undefined : parseLength(input.length);
    if (length === null || (length !== undefined && !inRange(length))) return { ok: false, error: "range" };
    if (length !== undefined && (prefix || suffix) && length <= prefix.length + suffix.length) return { ok: false, error: "length" };
    if (!prefix && !suffix && input.chars === "any") return { ok: false, error: "rule" };
    return { ok: true, pattern: { kind: "code", ...(prefix && { prefix }), ...(suffix && { suffix }), ...(length !== undefined && { length }), chars: input.chars } };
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
      const noun = pattern.chars === "digits" ? S.PATTERN_TARGET_DIGIT_CODES : pattern.chars === "alpha" ? S.PATTERN_TARGET_LETTER_CODES : S.PATTERN_TARGET_CODES;
      const ends = [pattern.prefix && S.PATTERN_TARGET_STARTING(pattern.prefix), pattern.suffix && S.PATTERN_TARGET_ENDING(pattern.suffix)].filter(Boolean).join(" and ");
      const type = pattern.chars === "alnum" ? S.PATTERN_TARGET_ALNUM : "";
      return `${pattern.length ? S.PATTERN_TARGET_LENGTH(pattern.length) : ""}${noun}${type ? ` ${type}` : ""}${ends ? ` ${ends}` : ""}`;
    }
    case "digits":
      return S.PATTERN_TARGET_DIGITS(pattern.count);
    case "custom":
      return S.PATTERN_TARGET_CUSTOM(pattern.source);
  }
}

export function patternLabel(pattern: Pattern): string {
  switch (pattern.kind) {
    case "code":
      return [
        pattern.prefix && S.PATTERN_LABEL_START(pattern.prefix),
        pattern.suffix && S.PATTERN_LABEL_END(pattern.suffix),
        pattern.chars === "alnum" && S.PATTERN_LABEL_ALNUM,
        pattern.chars === "alpha" && S.PATTERN_LABEL_ALPHA,
        pattern.chars === "digits" && S.PATTERN_LABEL_CODE_DIGITS,
        pattern.length && S.PATTERN_LABEL_LENGTH(pattern.length),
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
      return `code:${pattern.prefix ?? ""}:${pattern.suffix ?? ""}:${pattern.length ?? ""}:${pattern.chars}`;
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
  const token = trimSentencePunctuation(chunk);
  const closer = token.at(-1);
  const opener = closer && OPENING_BRACKETS[closer];
  if (!opener) return token;

  // Find the opener for the final bracket, accounting for nested pairs.
  let depth = 1;
  for (let i = token.length - 2; i >= 0; i--) {
    if (token[i] === closer) depth++;
    if (token[i] === opener) depth--;
    if (depth === 0) {
      return i === 0 ? trimSentencePunctuation(token.slice(1, -1)) : token;
    }
  }
  return trimSentencePunctuation(token.slice(0, -1));
}

function matchChunk(pattern: Exclude<Pattern, { kind: "custom" }>, chunk: string): string | null {
  const token = trimChunk(chunk);
  if (pattern.kind === "digits") {
    const value = normalizeDigits(token);
    return value.length === pattern.count && /^[0-9]+$/.test(value) ? value : null;
  }
  const prefix = pattern.prefix ?? "";
  const suffix = pattern.suffix ?? "";
  if (!token.startsWith(prefix) || !token.endsWith(suffix) || ((prefix || suffix) && token.length <= prefix.length + suffix.length)) return null;
  if (pattern.length !== undefined && [...token].length !== pattern.length) return null;
  const rawMiddle = token.slice(prefix.length, suffix ? -suffix.length : undefined);
  const middle = pattern.chars === "any" || pattern.chars === "digits" ? rawMiddle.replace(/[A-Za-z0-9]+/g, normalizeDigits) : rawMiddle;
  const value = prefix + middle + suffix;
  if (pattern.chars === "alnum" && (!/^[A-Za-z0-9._/-]+$/.test(middle) || !/[A-Za-z]/.test(middle) || !/[0-9]/.test(middle))) return null;
  if (pattern.chars === "alpha" && !/^[A-Za-z._/-]*[A-Za-z][A-Za-z._/-]*$/.test(middle)) return null;
  if (pattern.chars === "digits" && !/^[0-9._/-]*[0-9][0-9._/-]*$/.test(middle)) return null;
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
  return { kind: "code", prefix: letters, ...(length !== undefined && { length }), chars: "any" };
}

export function parsePattern(item: unknown): Pattern | null {
  if (typeof item !== "object" || item === null) return null;
  const raw = item as Record<string, unknown>;
  let result: BuildResult;
  if (raw.kind === "starts" && typeof raw.letters === "string") {
    return legacyStart(raw.letters, raw.length);
  } else if (raw.kind === "code" && typeof raw.chars === "string" && ["any", "alpha", "alnum", "digits"].includes(raw.chars)) {
    if ((raw.prefix !== undefined && typeof raw.prefix !== "string") || (raw.suffix !== undefined && typeof raw.suffix !== "string") || (raw.length !== undefined && typeof raw.length !== "number")) return null;
    const prefix = raw.prefix ?? "";
    const suffix = raw.suffix ?? "";
    if ((prefix && prefix !== prefix.trim()) || (suffix && suffix !== suffix.trim())) return null;
    result = buildPattern({ kind: "code", prefix: prefix as string, suffix: suffix as string, length: raw.length === undefined ? "" : String(raw.length), chars: raw.chars as "any" | "alpha" | "alnum" | "digits" });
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
