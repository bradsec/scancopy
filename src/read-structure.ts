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

function orderedLines(blocks: readonly OcrBlock[]): OcrLine[] {
  const ordered = [...blocks];
  const hasColumns = ordered.some((a) => ordered.some((b) => a !== b && a.bbox.x1 < b.bbox.x0 && a.bbox.y0 <= b.bbox.y1 && b.bbox.y0 <= a.bbox.y1));
  if (hasColumns) ordered.sort((a, b) => a.bbox.x0 - b.bbox.x0 || a.bbox.y0 - b.bbox.y0);
  return ordered.flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines));
}

// Line texts in reading order, for matching the next part's join.
export function pageLines(blocks: readonly OcrBlock[]): string[] {
  return orderedLines(blocks).map(lineText).filter(Boolean);
}

// previousLines are the prior part's pageLines. Leading lines that exactly
// match one of its last five are the overlap of two photos and are dropped;
// nothing is fuzzy-matched. A photo that only repeats that tail is kept whole
// rather than becoming an empty part.
export function structurePage(blocks: readonly OcrBlock[], number = 1, previousLines: readonly string[] = []): ReadPart {
  const lines = orderedLines(blocks);
  const tail = new Set(previousLines.slice(-5));
  let start = 0;
  while (start < lines.length && (!lineText(lines[start]) || tail.has(lineText(lines[start])))) start++;
  if (lines.slice(start).every((line) => !lineText(line))) start = 0;
  const result: ReadBlock[] = [];
  const heights = lines.map((line) => line.bbox.y1 - line.bbox.y0).sort((a, b) => a - b);
  const medianHeight = heights[Math.floor(heights.length / 2)] ?? 0;
  let previousLine: OcrLine | null = null;
  for (let i = start; i < lines.length; i++) {
    const line = lines[i];
    const text = lineText(line);
    if (!text) continue;
    const words = marked(line);
    if (words.length && words.filter((word) => word.unclear).length > words.length / 2) {
      result.push({ kind: "unreadable", text, words });
      previousLine = line;
      continue;
    }
    const step = /^(?:([0-9]{1,2})[.)]|Step ([0-9]+))\s+(.+)$/iu.exec(text);
    if (step) {
      const number = Number(step[1] ?? step[2]);
      const last = result.at(-1);
      const group = last?.kind === "steps" ? last : { kind: "steps" as const, text: "", steps: [], checkOrder: false };
      if (last !== group) result.push(group);
      if (group.steps.length && number !== group.steps.at(-1)!.number + 1) group.checkOrder = true;
      group.steps.push({ number, text: step[3], words });
      previousLine = line;
      continue;
    }
    const last = result.at(-1);
    const close = previousLine && line.bbox.y0 - previousLine.bbox.y1 <= 0.5 * medianHeight && Math.abs(line.bbox.x0 - previousLine.bbox.x0) <= medianHeight;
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
  }
  return { number, blocks: result };
}
