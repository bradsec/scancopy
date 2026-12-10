import type { ReadDocument } from "./read-structure.ts";
import { S } from "./strings.ts";

export type SpeechUnit = { text: string; part: number; block: number; sentence: number };

export function sentences(text: string): string[] {
  const protectedText = text.trim().replace(/\b(Dr|Mr|Mrs|Ms|Prof|St)\./giu, "$1\u0001");
  return protectedText.split(/(?<=[.!?])\s+(?=[A-Z])/u).map((sentence) => sentence.replaceAll("\u0001", ".").trim()).filter(Boolean);
}

export function sentenceChunks<T extends { text: string; unclear: boolean }>(value: string, words: readonly T[]): { text: string; start: number; words: T[] }[] {
  const positions: { word: T; at: number }[] = [];
  let wordEnd = 0;
  for (const word of words) {
    const at = value.indexOf(word.text, wordEnd);
    if (at < 0) continue;
    positions.push({ word, at });
    wordEnd = at + word.text.length;
  }
  let offset = 0;
  return sentences(value).map((text) => {
    const start = value.indexOf(text, offset);
    offset = start + text.length;
    return { text, start, words: positions.filter(({ at }) => at >= start && at < offset).map(({ word }) => word) };
  });
}

function spoken(text: string): string {
  return text.replace(/\b(kJ|Cal|mg|g|mL)\b/giu, (unit) => ({ kj: "kilojoules", cal: "calories", mg: "milligrams", g: "grams", ml: "millilitres" })[unit.toLowerCase() as "kj" | "cal" | "mg" | "g" | "ml"]);
}

function runningText(text: string, words: { text: string; unclear: boolean }[]): string {
  let cursor = 0;
  let result = "";
  for (const word of words) {
    const at = text.indexOf(word.text, cursor);
    if (at < 0) continue;
    result += text.slice(cursor, at) + word.text + (word.unclear ? S.READ_UNCLEAR_SPEECH : "");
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
      if (block.kind === "heading" || block.kind === "paragraph") sentenceChunks(block.text, block.words).forEach(({ text, words }) => append(runningText(text, words)));
      else if (block.kind === "unreadable") append(S.READ_UNREADABLE);
      else if (block.kind === "steps") block.steps.forEach((step) => sentences(step.text).forEach((text, index) => append(index === 0 ? S.READ_SPEECH_STEP(step.number, text) : text)));
    });
  }
  return units;
}
