import { getStorage, type HistoryEntry } from "./history.ts";
import { buildReadDocument, type MarkedWord, type ReadBlock, type ReadDocument, type ReadPart } from "./read-structure.ts";
import { S } from "./strings.ts";

export type SavedRead = { id: string; time: number; title: string; document: ReadDocument; truncated: boolean };

const KEY = "read-history-v1";
const CAP = 20;
const MAX_BYTES = 32 * 1024;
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
  return null;
}

function cleanDocument(value: unknown): ReadDocument | null {
  if (!record(value) || !Array.isArray(value.parts)) return null;
  const parts: ReadPart[] = [];
  for (const part of value.parts) {
    if (!record(part) || !Number.isSafeInteger(part.number) || !Array.isArray(part.blocks)) return null;
    const blocks = part.blocks.map(cleanBlock);
    if (blocks.some((block) => !block)) return null;
    parts.push({ number: part.number as number, blocks: blocks as ReadBlock[] });
  }
  return buildReadDocument(parts);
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
        result = `${result.slice(0, offset)}${S.READ_UNCLEAR_SUFFIX}${result.slice(offset)}`;
        offset += S.READ_UNCLEAR_SUFFIX.length;
      }
    }
    return result;
  };
  return document.parts.flatMap((part) => part.blocks.flatMap((block) => {
    if (block.kind === "steps") return block.steps.map((step) => `${step.number}. ${markedText(step)}`);
    return block.text ? [markedText(block)] : [];
  })).join("\n");
}

export type HistoryRow = { kind: "scan"; entry: HistoryEntry } | { kind: "read"; entry: SavedRead };

// The History view only: both stores keep their own keys (architecture D7).
// Newest first; on equal times a saved read comes first.
export function mergeHistory(scans: readonly HistoryEntry[], reads: readonly SavedRead[]): HistoryRow[] {
  const rows: HistoryRow[] = [
    ...reads.map((entry) => ({ kind: "read" as const, entry })),
    ...scans.map((entry) => ({ kind: "scan" as const, entry })),
  ];
  return rows.sort((a, b) => b.entry.time - a.entry.time);
}

const PREVIEW_LENGTH = 80;

// A one-line taste of the text after the title, for the History row.
export function readPreview(read: SavedRead): string {
  const lines = readText(read.document).split("\n");
  if (lines[0] === read.title) lines.shift();
  const preview = lines.join(" ").trim();
  return preview.length > PREVIEW_LENGTH ? `${preview.slice(0, PREVIEW_LENGTH - 1)}\u2026` : preview;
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
    if (entry.truncated) entry.document = buildReadDocument(entry.document.parts);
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
