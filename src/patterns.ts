// Text-mode match patterns. Pure logic only: no DOM, so node:test can load it.

export type Pattern =
  | { kind: "starts"; letters: string; length?: number }
  | { kind: "digits"; count: number }
  | { kind: "custom"; source: string };

export type PatternInput =
  | { kind: "starts"; letters: string; length: string }
  | { kind: "digits"; count: string }
  | { kind: "custom"; source: string };

export type PatternError =
  | "letters"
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
}

export interface OcrLine {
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

const DIGIT_LOOKALIKES: Record<string, string> = { O: "0", I: "1", l: "1", S: "5", B: "8" };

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
  if (input.kind === "starts") {
    const letters = input.letters.trim().toUpperCase();
    if (!/^[A-Z]+$/.test(letters) || letters.length >= LENGTH_MAX) return { ok: false, error: "letters" };
    if (input.length.trim() === "") return { ok: true, pattern: { kind: "starts", letters } };
    const length = parseLength(input.length);
    if (length === null || !inRange(length)) return { ok: false, error: "range" };
    if (length <= letters.length) return { ok: false, error: "length" };
    return { ok: true, pattern: { kind: "starts", letters, length } };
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

export function patternLabel(pattern: Pattern): string {
  switch (pattern.kind) {
    case "starts":
      return pattern.length
        ? `Starts with ${pattern.letters} (${pattern.length} characters)`
        : `Starts with ${pattern.letters}`;
    case "digits":
      return pattern.count === 1 ? "1 digit" : `${pattern.count} digits`;
    case "custom":
      return `Custom pattern: ${pattern.source}`;
  }
}

export function patternKey(pattern: Pattern): string {
  switch (pattern.kind) {
    case "starts":
      return `starts:${pattern.letters}:${pattern.length ?? ""}`;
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

function tokens(text: string): string[] {
  return text.match(/[A-Za-z0-9]+/g) ?? [];
}

function matchWord(pattern: Pattern & { kind: "starts" | "digits" }, text: string): string | null {
  for (const token of tokens(text)) {
    if (pattern.kind === "digits") {
      const value = normalizeDigits(token);
      if (value.length === pattern.count && /^[0-9]+$/.test(value)) return value;
      continue;
    }
    const prefixLength = pattern.letters.length;
    if (token.length <= prefixLength) continue;
    if (token.slice(0, prefixLength).toUpperCase() !== pattern.letters) continue;
    if (pattern.length && token.length !== pattern.length) continue;
    const suffix = token.slice(prefixLength);
    if (!/^[0-9OIlSB]+$/.test(suffix)) continue;
    return token.slice(0, prefixLength) + suffix.replace(/[OIlSB]/g, (ch) => DIGIT_LOOKALIKES[ch]);
  }
  return null;
}

function union(boxes: Bbox[]): Bbox {
  return {
    x0: Math.min(...boxes.map((b) => b.x0)),
    y0: Math.min(...boxes.map((b) => b.y0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    y1: Math.max(...boxes.map((b) => b.y1)),
  };
}

// Custom patterns may span words, so they run on each line's text with
// single spaces between words and map the match back to the words it covers.
function matchLine(source: string, line: OcrLine): TextMatch[] {
  const words = line.words.filter((word) => word.text.trim() !== "");
  const spans: { start: number; end: number; bbox: Bbox }[] = [];
  let text = "";
  for (const word of words) {
    if (text) text += " ";
    const value = word.text.trim();
    spans.push({ start: text.length, end: text.length + value.length, bbox: word.bbox });
    text += value;
  }
  const found: TextMatch[] = [];
  for (const match of text.matchAll(new RegExp(source, "g"))) {
    if (!match[0]) continue;
    const start = match.index;
    const end = start + match[0].length;
    const covered = spans.filter((span) => span.start < end && span.end > start);
    if (covered.length) found.push({ value: match[0], bbox: union(covered.map((span) => span.bbox)) });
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
    for (const word of line.words) {
      const value = matchWord(pattern, word.text);
      if (value) found.push({ value, bbox: word.bbox });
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

// Stored patterns are rebuilt through buildPattern so data written by an
// older or tampered page can never activate a pattern the form would refuse.
export function parsePattern(item: unknown): Pattern | null {
  if (typeof item !== "object" || item === null) return null;
  const raw = item as Record<string, unknown>;
  let result: BuildResult;
  if (raw.kind === "starts" && typeof raw.letters === "string") {
    if (raw.length !== undefined && typeof raw.length !== "number") return null;
    result = buildPattern({ kind: "starts", letters: raw.letters, length: raw.length === undefined ? "" : String(raw.length) });
    if (result.ok && result.pattern.kind === "starts" && result.pattern.letters !== raw.letters) return null;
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
