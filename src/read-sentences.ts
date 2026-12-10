import type { NutritionCell, ReadDocument } from "./read-structure.ts";

export type SpeechUnit = { text: string; part: number; block: number; sentence: number };

function sentences(text: string): string[] {
  const protectedText = text.trim().replace(/\b(Dr|Mr|Mrs|Ms|Prof|St)\./giu, "$1\u0001");
  return protectedText.split(/(?<=[.!?])\s+(?=[A-Z])/u).map((sentence) => sentence.replaceAll("\u0001", ".").trim()).filter(Boolean);
}

function spoken(text: string): string {
  return text.replace(/\b(kJ|Cal|mg|g|mL)\b/giu, (unit) => ({ kj: "kilojoules", cal: "calories", mg: "milligrams", g: "grams", ml: "millilitres" })[unit.toLowerCase() as "kj" | "cal" | "mg" | "g" | "ml"]);
}

function cellSpeech(cell: NutritionCell): string {
  if (cell.state === "not-read") return "not read";
  const value = spoken(cell.text);
  return cell.state === "unclear" ? `${value}, unclear, check the pack` : value;
}

function runningText(text: string, words: { text: string; unclear: boolean }[]): string {
  let cursor = 0;
  let result = "";
  for (const word of words) {
    const at = text.indexOf(word.text, cursor);
    if (at < 0) continue;
    result += text.slice(cursor, at) + word.text + (word.unclear ? ", unclear, check the pack" : "");
    cursor = at + word.text.length;
  }
  return result + text.slice(cursor);
}

export function speechUnits(document: ReadDocument): readonly SpeechUnit[] {
  const units: SpeechUnit[] = [];
  for (const part of document.parts) {
    part.blocks.forEach((block, blockIndex) => {
      let sentence = 0;
      const append = (text: string) => {
        if (text.trim()) units.push({ text: text.trim(), part: part.number, block: blockIndex, sentence: sentence++ });
      };
      if (block.kind === "heading" || block.kind === "paragraph") sentences(runningText(block.text, block.words)).forEach(append);
      else if (block.kind === "unreadable") append("This part was too small to read.");
      else if (block.kind === "steps") block.steps.forEach((step) => sentences(step.text).forEach((text, index) => append(index === 0 ? `Step ${step.number}. ${text}` : text)));
      else if (block.kind === "nutrition") block.rows.forEach((row) => append(`${row.label}. ${block.perServe}, ${cellSpeech(row.perServe)}. ${spoken(block.per100)}, ${cellSpeech(row.per100)}.`));
    });
  }
  return units;
}
