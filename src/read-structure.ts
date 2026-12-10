export type Bbox = { x0: number; y0: number; x1: number; y1: number };
export type ReadWord = { text: string; confidence: number; bbox: Bbox };
export type OcrLine = { text: string; words: ReadWord[]; bbox: Bbox };
export type OcrParagraph = { lines: OcrLine[]; bbox: Bbox };
export type OcrBlock = { paragraphs: OcrParagraph[]; bbox: Bbox };
export type MarkedWord = ReadWord & { unclear: boolean };
export type ReadBlock =
  | { kind: "heading" | "paragraph"; text: string; words: MarkedWord[] }
  | { kind: "steps"; text: string; steps: { number: number; text: string; words: MarkedWord[] }[]; checkOrder: boolean }
  | { kind: "unreadable"; text: string; words: MarkedWord[] };
export type ReadPart = { number: number; blocks: ReadBlock[] };
export type ReadDocument = { parts: ReadPart[]; unclearWords: number };

// The single place unclearWords is derived; callers never set it by hand.
export function buildReadDocument(parts: ReadPart[]): ReadDocument {
  const unclearWords = parts.flatMap((part) => part.blocks).reduce((count, block) => count + (block.kind === "steps"
    ? block.steps.flatMap((step) => step.words) : block.words).filter((word) => word.unclear).length, 0);
  return { parts, unclearWords };
}

const marked = (line: OcrLine): MarkedWord[] => line.words.map((word) => ({ ...word, unclear: word.confidence < 60 }));
const lineText = (line: OcrLine): string => line.words.map((word) => word.text).join(" ").trim() || line.text.trim();
const join = (left: string, right: string): string => /-$/u.test(left) && /^[a-z]/u.test(right)
  ? left.slice(0, -1) + right : `${left} ${right}`.trim();

// A word gap this many word heights wide is a column gap, not a space. On the
// 26 sample photos, Tesseract PSM 3 lines that spanned two columns had gaps
// of 3 to 12 word heights; spaces inside a column stay under 1.
const COLUMN_GAP = 2.5;

type Segment = { line: OcrLine; block: number };
const STEP = /^(?:([0-9]{1,2})[.)]|Step ([0-9]+))\s+(.+)$/iu;

const median = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

// Splits a line where a word gap shows it runs into a neighbouring column.
function splitLine(line: OcrLine): OcrLine[] {
  const words = line.words.filter((word) => word.text.trim());
  if (words.length < 2) return [line];
  const gap = COLUMN_GAP * median(words.map((word) => word.bbox.y1 - word.bbox.y0));
  const runs: ReadWord[][] = [[words[0]]];
  for (let i = 1; i < words.length; i++) {
    const next = words.slice(i, i + 2).map((word) => word.text).join(" ");
    // A value after the gap (464kJ, 5%, <1g) is a table cell on the same row,
    // so the row stays whole; a printed step number still starts a new run.
    const value = /^[0-9<>~%.,-]/u.test(next) && !STEP.test(next);
    if (words[i].bbox.x0 - words[i - 1].bbox.x1 > gap && !value) runs.push([]);
    runs.at(-1)!.push(words[i]);
  }
  if (runs.length === 1) return [line];
  return runs.map((run) => ({
    text: run.map((word) => word.text).join(" "),
    words: run,
    bbox: {
      x0: Math.min(...run.map((word) => word.bbox.x0)), y0: Math.min(...run.map((word) => word.bbox.y0)),
      x1: Math.max(...run.map((word) => word.bbox.x1)), y1: Math.max(...run.map((word) => word.bbox.y1)),
    },
  }));
}

// Recursive cut: columns left to right where a clear vertical gap runs the
// whole height, otherwise rows top to bottom. A set with no clean cut keeps
// Tesseract's order, so overlapping layouts are not reshuffled.
function readingOrder(items: Segment[], minGap: number): Segment[] {
  if (items.length < 2) return items;
  const byX = [...items].sort((a, b) => a.line.bbox.x0 - b.line.bbox.x0);
  let right = -Infinity;
  for (let i = 0; i < byX.length; i++) {
    if (i > 0 && byX[i].line.bbox.x0 - right >= minGap) {
      const left = new Set(byX.slice(0, i));
      return [...readingOrder(items.filter((item) => left.has(item)), minGap), ...readingOrder(items.filter((item) => !left.has(item)), minGap)];
    }
    right = Math.max(right, byX[i].line.bbox.x1);
  }
  const byY = [...items].sort((a, b) => a.line.bbox.y0 - b.line.bbox.y0);
  let bottom = -Infinity;
  for (let i = 0; i < byY.length; i++) {
    if (i > 0 && byY[i].line.bbox.y0 > bottom) {
      const top = new Set(byY.slice(0, i));
      return [...readingOrder(items.filter((item) => top.has(item)), minGap), ...readingOrder(items.filter((item) => !top.has(item)), minGap)];
    }
    bottom = Math.max(bottom, byY[i].line.bbox.y1);
  }
  return items;
}

function orderedLines(blocks: readonly OcrBlock[]): Segment[] {
  const segments = blocks.flatMap((block, index) => block.paragraphs.flatMap((paragraph) => paragraph.lines)
    .flatMap(splitLine).map((line) => ({ line, block: index })));
  return readingOrder(segments, median(segments.map(({ line }) => line.bbox.y1 - line.bbox.y0)));
}

// Line texts in reading order, for matching the next part's join.
export function pageLines(blocks: readonly OcrBlock[]): string[] {
  return orderedLines(blocks).map(({ line }) => lineText(line)).filter(Boolean);
}

// previousLines are the prior part's pageLines. Leading lines that exactly
// match one of its last five are the overlap of two photos and are dropped;
// nothing is fuzzy-matched. A photo that only repeats that tail is kept whole
// rather than becoming an empty part.
export function structurePage(blocks: readonly OcrBlock[], number = 1, previousLines: readonly string[] = []): ReadPart {
  const segments = orderedLines(blocks);
  const lines = segments.map(({ line }) => line);
  const tail = new Set(previousLines.slice(-5));
  let start = 0;
  while (start < lines.length && (!lineText(lines[start]) || tail.has(lineText(lines[start])))) start++;
  if (lines.slice(start).every((line) => !lineText(line))) start = 0;
  const result: ReadBlock[] = [];
  const heights = lines.map((line) => line.bbox.y1 - line.bbox.y0).sort((a, b) => a - b);
  const medianHeight = heights[Math.floor(heights.length / 2)] ?? 0;
  let previousLine: OcrLine | null = null;
  let previousBlock = -1;
  for (let i = start; i < lines.length; i++) {
    const line = lines[i];
    const text = lineText(line);
    if (!text) continue;
    const words = marked(line);
    if (words.length && words.filter((word) => word.unclear).length > words.length / 2) {
      result.push({ kind: "unreadable", text, words });
      previousLine = line;
      previousBlock = segments[i].block;
      continue;
    }
    const step = STEP.exec(text);
    if (step) {
      const number = Number(step[1] ?? step[2]);
      const last = result.at(-1);
      const group = last?.kind === "steps" ? last : { kind: "steps" as const, text: "", steps: [], checkOrder: false };
      if (last !== group) result.push(group);
      if (group.steps.length && number !== group.steps.at(-1)!.number + 1) group.checkOrder = true;
      group.steps.push({ number, text: step[3], words });
      previousLine = line;
      previousBlock = segments[i].block;
      continue;
    }
    const last = result.at(-1);
    // Only lines from the same OCR block continue a step or paragraph.
    const close = previousLine && segments[i].block === previousBlock && line.bbox.y0 - previousLine.bbox.y1 <= 0.5 * medianHeight && Math.abs(line.bbox.x0 - previousLine.bbox.x0) <= medianHeight;
    if (last?.kind === "steps" && close) {
      const current = last.steps.at(-1)!;
      current.text = join(current.text, text);
      current.words.push(...words);
    } else {
      const heading = i < lines.length - 1 && words.length <= 6 && (/^[^a-z]*[A-Z][^a-z]*$/u.test(text) || line.bbox.y1 - line.bbox.y0 >= medianHeight * 1.3);
      if (heading) result.push({ kind: "heading", text, words });
      else if (last?.kind === "paragraph" && close) {
        last.text = join(last.text, text);
        last.words.push(...words);
      } else result.push({ kind: "paragraph", text, words });
    }
    previousLine = line;
    previousBlock = segments[i].block;
  }
  for (const block of result) {
    if (block.kind !== "steps") continue;
    // A shuffled but complete run (for example 3, 1, 2) came from column
    // order, not the print; show it ascending. Gaps and repeats stay as
    // printed with the check note.
    const numbers = block.steps.map((step) => step.number).sort((a, b) => a - b);
    if (block.checkOrder && numbers.every((n, i) => n === numbers[0] + i)) {
      block.steps.sort((a, b) => a.number - b.number);
      block.checkOrder = false;
    }
  }
  return { number, blocks: result };
}
