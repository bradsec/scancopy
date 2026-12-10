import type { Bbox, NutritionCell, NutritionRow, NutritionTable, OcrBlock, OcrLine, ReadWord } from "./read-structure.ts";

const NUTRIENT = /^(?:energy|protein|fat(?:,? total)?|saturated|carbohydrate(?:,? total)?|sugars|sodium|potassium|(?:dietary )?fibre|fiber)$/iu;
const nutrientKey = (label: string): string => label.replace(/^\s*-\s*/u, "").toLowerCase();
const wordText = (line: OcrLine): string => line.words.map((word) => word.text).join(" ").trim() || line.text.trim();
const centre = (word: ReadWord): number => (word.bbox.x0 + word.bbox.x1) / 2;
const empty = (): NutritionCell => ({ state: "not-read", text: "", words: [] });
const cell = (words: ReadWord[]): NutritionCell => words.length
  ? { state: "unclear", text: words.map((word) => word.text).join(" "), words }
  : empty();
const number = (text: string): number | null => /^\d+(?:\.\d+)?$/u.test(text) ? Number(text) : null;

export function detectNutrition(blocks: readonly OcrBlock[]): { rectangle: Bbox } | null {
  const lines = blocks.flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines));
  const header = lines.some((line) => /nutri\w*\s+inform\w*/iu.test(wordText(line)));
  const nutrientLines = lines.filter((line) => NUTRIENT.test(nutrientKey(wordText(line).replace(/\s+\d.*$/u, ""))) && line.words.some((word) => /\d/u.test(word.text)));
  if (!header && nutrientLines.length < 3) return null;
  const boxes = lines.map((line) => line.bbox);
  if (!boxes.length) return null;
  return { rectangle: { x0: Math.min(...boxes.map((box) => box.x0)), y0: Math.min(...boxes.map((box) => box.y0)), x1: Math.max(...boxes.map((box) => box.x1)), y1: Math.max(...boxes.map((box) => box.y1)) } };
}

function field(lines: readonly OcrLine[], label: RegExp): NutritionCell {
  const line = lines.find((candidate) => label.test(wordText(candidate)));
  if (!line) return empty();
  const colon = line.words.findIndex((word) => word.text.includes(":"));
  return cell(colon >= 0 ? line.words.slice(colon + 1) : []);
}

function parsed(cellValue: NutritionCell, row: string): { value: number; unit: string; precision: number } | null {
  if (cellValue.state === "not-read" || cellValue.words.some((word) => word.confidence < 70)) return null;
  const match = /^(\d+(?:\.\d+)?)\s*(kJ|Cal|mg|g)$/iu.exec(cellValue.text);
  if (!match) return null;
  const value = number(match[1]);
  if (value === null) return null;
  const unit = match[2].toLowerCase();
  const allowed = row === "energy" ? ["kj", "cal"] : row === "sodium" || row === "potassium" ? ["mg"] : ["g"];
  if (!allowed.includes(unit)) return null;
  return { value, unit, precision: 10 ** -(match[1].split(".")[1]?.length ?? 0) };
}

export function parseNutrition(lines: readonly OcrLine[]): NutritionTable | null {
  const headerIndex = lines.findIndex((line) => /per\s+serv(?:e|ing)\b.*per\s+100\s*(?:g|ml)/iu.test(wordText(line)));
  if (headerIndex < 0) return null;
  const header = lines[headerIndex];
  const per = header.words.filter((word) => /^per$/iu.test(word.text));
  if (per.length !== 2 || centre(per[1]) - centre(per[0]) < 20) return null;
  const boundary = (centre(per[0]) + centre(per[1])) / 2;
  const servingSize = field(lines.slice(0, headerIndex), /^serving\s+size\b/iu);
  const servingsPerPackage = field(lines.slice(0, headerIndex), /^servings\s+per\s+package\b/iu);
  const sizeMatch = servingSize.state !== "not-read" && /^\s*(\d+(?:\.\d+)?)\s*(g|mL)\s*$/iu.exec(servingSize.text);
  const servingSizeValue = sizeMatch && servingSize.words.every((word) => word.confidence >= 70) ? Number(sizeMatch[1]) : null;
  if (servingSize.state !== "not-read" && servingSizeValue !== null && servingSizeValue > 0) servingSize.state = "confirmed";
  if (servingsPerPackage.state !== "not-read" && /^\d+$/u.test(servingsPerPackage.text) && servingsPerPackage.words.every((word) => word.confidence >= 70)) servingsPerPackage.state = "confirmed";
  const rows: NutritionRow[] = [];
  for (const line of lines.slice(headerIndex + 1)) {
    const labelWords = line.words.filter((word) => centre(word) < centre(per[0]) - 20).sort((a, b) => a.bbox.x0 - b.bbox.x0);
    const label = labelWords.map((word) => word.text).join(" ").trim();
    if (!NUTRIENT.test(nutrientKey(label))) continue;
    const valueWords = line.words.filter((word) => !labelWords.includes(word));
    const serveWords = valueWords.filter((word) => centre(word) < boundary).sort((a, b) => a.bbox.x0 - b.bbox.x0);
    const per100Words = valueWords.filter((word) => centre(word) >= boundary).sort((a, b) => a.bbox.x0 - b.bbox.x0);
    rows.push({ label, perServe: cell(serveWords), per100: cell(per100Words) });
  }
  if (!rows.length || !rows.some((row) => row.perServe.state !== "not-read") || !rows.some((row) => row.per100.state !== "not-read")) return null;
  for (const row of rows) {
    const key = nutrientKey(row.label);
    const serve = parsed(row.perServe, key);
    const per100 = parsed(row.per100, key);
    if (!serve || !per100 || servingSizeValue === null || servingSizeValue <= 0 || serve.unit !== per100.unit) continue;
    const expected = serve.value * 100 / servingSizeValue;
    if (Math.abs(per100.value - expected) > Math.max(expected * 0.1, per100.precision)) continue;
    if (serve.unit === "g" && key !== "energy" && per100.value > 100) continue;
    row.perServe.state = "confirmed";
    row.per100.state = "confirmed";
  }
  const hierarchy: [string, string][] = [["saturated", "fat"], ["sugars", "carbohydrate"]];
  for (const [child, parent] of hierarchy) {
    const childRow = rows.find((row) => nutrientKey(row.label) === child);
    const parentRow = rows.find((row) => nutrientKey(row.label).startsWith(parent));
    if (!childRow || !parentRow) continue;
    for (const column of ["perServe", "per100"] as const) {
      const childValue = parsed(childRow[column], child);
      const parentValue = parsed(parentRow[column], parent);
      if (childRow[column].state === "confirmed" && (parentRow[column].state !== "confirmed" || !childValue || !parentValue || childValue.value > parentValue.value)) childRow[column] = { ...childRow[column], state: "unclear" };
    }
  }
  return { kind: "nutrition", text: "", perServe: "Per serve", per100: wordText(header).match(/Per\s+100\s*(?:g|mL)/iu)?.[0] ?? "Per 100 g", servingSize, servingsPerPackage, rows };
}
