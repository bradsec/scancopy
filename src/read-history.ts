import { getStorage } from "./history.ts";
import type { MarkedWord, ReadBlock, ReadDocument } from "./read-structure.ts";

export type SavedRead = { id: string; time: number; title: string; document: ReadDocument; truncated: boolean };

const KEY = "read-history-v1";
const CAP = 20;
const MAX_BYTES = 32 * 1024;
const blank = (): ReadDocument => ({ parts: [], unclearWords: 0, unclearCells: 0, tableLayoutFailed: false });
const text = (value: unknown): value is string => typeof value === "string";
const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const serialize = (value: unknown): string => JSON.stringify(value, (key, item) => key === "bbox" ? undefined : item);

function cleanWords(value: unknown): MarkedWord[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((word) => record(word) && text(word.text) && typeof word.unclear === "boolean"
    ? [{ text: word.text, confidence: word.unclear ? 0 : 100, unclear: word.unclear, bbox: { x0: 0, y0: 0, x1: 0, y1: 0 } }]
    : []);
}

function cleanBlock(value: unknown): ReadBlock | null {
  if (!record(value)) return null;
  if ((value.kind === "heading" || value.kind === "paragraph" || value.kind === "unreadable") && text(value.text)) {
    return { kind: value.kind, text: value.text, words: cleanWords(value.words) };
  }
  if (value.kind === "steps" && Array.isArray(value.steps)) {
    const steps = value.steps.filter((step): step is { number: number; text: string; words?: unknown } => record(step) && Number.isSafeInteger(step.number) && text(step.text))
      .map((step) => ({ number: step.number, text: step.text, words: cleanWords(step.words) }));
    return steps.length ? { kind: "steps", text: "", steps, checkOrder: value.checkOrder === true } : null;
  }
  if (value.kind === "nutrition" && text(value.perServe) && text(value.per100) && Array.isArray(value.rows)) {
    const cleanCell = (input: unknown) => {
      if (!record(input) || !text(input.text) || !["confirmed", "unclear", "not-read"].includes(String(input.state))) return null;
      return input.state === "not-read" ? { state: "not-read" as const, text: "" as const, words: [] as [] }
        : { state: input.state as "confirmed" | "unclear", text: input.text, words: [] };
    };
    const servingSize = cleanCell(value.servingSize);
    const servingsPerPackage = cleanCell(value.servingsPerPackage);
    if (!servingSize || !servingsPerPackage) return null;
    const rows = value.rows.map((row) => {
      if (!record(row) || !text(row.label)) return null;
      const perServe = cleanCell(row.perServe);
      const per100 = cleanCell(row.per100);
      return perServe && per100 ? { label: row.label, perServe, per100 } : null;
    });
    if (!rows.length || rows.some((row) => !row)) return null;
    return { kind: "nutrition", text: "", perServe: value.perServe, per100: value.per100, servingsPerPackage, servingSize, rows: rows as NonNullable<typeof rows[number]>[] };
  }
  return null;
}

function cleanDocument(value: unknown): ReadDocument | null {
  if (!record(value) || !Array.isArray(value.parts) || typeof value.tableLayoutFailed !== "boolean") return null;
  const result = blank();
  result.tableLayoutFailed = value.tableLayoutFailed;
  for (const part of value.parts) {
    if (!record(part) || !Number.isSafeInteger(part.number) || !Array.isArray(part.blocks)) return null;
    const blocks = part.blocks.map(cleanBlock);
    if (blocks.some((block) => !block)) return null;
    result.parts.push({ number: part.number as number, blocks: blocks as ReadBlock[] });
  }
  result.unclearWords = Number.isSafeInteger(value.unclearWords) && (value.unclearWords as number) >= 0 ? value.unclearWords as number : 0;
  result.unclearCells = Number.isSafeInteger(value.unclearCells) && (value.unclearCells as number) >= 0 ? value.unclearCells as number : 0;
  return result;
}

export function readText(document: ReadDocument): string {
  const markedText = (value: { text: string; words: MarkedWord[] }): string => {
    let result = value.text;
    let offset = 0;
    for (const word of value.words) {
      const index = result.indexOf(word.text, offset);
      if (index < 0) continue;
      offset = index + word.text.length;
      if (word.unclear) {
        result = `${result.slice(0, offset)} (unclear)${result.slice(offset)}`;
        offset += " (unclear)".length;
      }
    }
    return result;
  };
  return document.parts.flatMap((part) => part.blocks.flatMap((block) => {
    if (block.kind === "steps") return block.steps.map((step) => `${step.number}. ${markedText(step)}`);
    if (block.kind === "nutrition") return block.rows.map((row) => {
      const display = (cell: typeof row.perServe) => cell.state === "not-read" ? "not read" : `${cell.text}${cell.state === "unclear" ? " (unclear)" : ""}`;
      return `${row.label}: ${display(row.perServe)} per serve, ${display(row.per100)} ${block.per100.replace(/^P/u, "p")}`;
    });
    return block.text ? [markedText(block)] : [];
  })).join("\n");
}

export class ReadHistory {
  readonly available: boolean;
  #storage: Storage | null;
  #entries: SavedRead[] = [];

  constructor() {
    this.#storage = getStorage();
    this.available = this.#storage !== null;
    try {
      const parsed: unknown = JSON.parse(this.#storage?.getItem(KEY) ?? "[]");
      if (Array.isArray(parsed)) this.#entries = parsed.slice(0, CAP).flatMap((entry) => {
        if (!record(entry) || !text(entry.id) || !text(entry.title) || !Number.isFinite(entry.time) || typeof entry.truncated !== "boolean") return [];
        const document = cleanDocument(entry.document);
        return document ? [{ id: entry.id, time: entry.time as number, title: entry.title, document, truncated: entry.truncated }] : [];
      });
    } catch { /* Corrupt storage is ignored. */ }
  }

  get entries(): readonly SavedRead[] { return this.#entries; }

  save(document: ReadDocument): { ok: boolean; entry?: SavedRead } {
    if (!this.#storage) return { ok: false };
    const clean = cleanDocument(document);
    if (!clean || !readText(clean).trim()) return { ok: false };
    const title = clean.parts.flatMap((part) => part.blocks).find((block) => block.kind === "heading")?.text || readText(clean).slice(0, 40);
    const entry: SavedRead = { id: crypto.randomUUID(), time: Date.now(), title, document: clean, truncated: false };
    const bytes = () => new TextEncoder().encode(serialize(entry)).length;
    while (bytes() > MAX_BYTES) {
      const part = entry.document.parts.at(-1);
      if (!part) return { ok: false };
      if (part.blocks.length) part.blocks.pop();
      else entry.document.parts.pop();
      entry.truncated = true;
      if (!readText(entry.document).trim()) return { ok: false };
    }
    if (entry.truncated) {
      const blocks = entry.document.parts.flatMap((part) => part.blocks);
      entry.document.unclearWords = blocks.reduce((count, block) => count + (block.kind === "steps"
        ? block.steps.flatMap((step) => step.words).filter((word) => word.unclear).length
        : block.kind === "nutrition" ? 0 : block.words.filter((word) => word.unclear).length), 0);
      entry.document.unclearCells = blocks.reduce((count, block) => block.kind === "nutrition"
        ? count + [block.servingSize, block.servingsPerPackage, ...block.rows.flatMap((row) => [row.perServe, row.per100])].filter((cell) => cell.state === "unclear").length
        : count, 0);
    }
    const next = [entry, ...this.#entries].slice(0, CAP);
    try { this.#storage.setItem(KEY, serialize(next)); }
    catch { return { ok: false }; }
    this.#entries = next;
    return { ok: true, entry };
  }

  delete(id: string): boolean {
    if (!this.#storage) return false;
    const next = this.#entries.filter((entry) => entry.id !== id);
    if (next.length === this.#entries.length) return false;
    try { this.#storage.setItem(KEY, serialize(next)); }
    catch { return false; }
    this.#entries = next;
    return true;
  }

  clear(): boolean {
    if (!this.#storage) return false;
    try { this.#storage.removeItem(KEY); }
    catch { return false; }
    this.#entries = [];
    return true;
  }
}
