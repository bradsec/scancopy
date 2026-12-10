// Pure logic for NFC mode: turns the untrusted records on a tag into values
// the user can copy.

export const MAX_VALUE_BYTES = 8192;
export const MAX_RECORDS = 20;

// The parts of a Web NFC NDEFRecord this app reads.
export interface NfcRecord {
  recordType: string;
  mediaType?: string;
  encoding?: string;
  data?: DataView | null;
  toRecords?: () => readonly NfcRecord[] | null | undefined;
}

export interface NfcItem {
  rawValue: string;
  format: "nfc_text" | "nfc_url";
}

export type NfcReading =
  | { kind: "items"; items: NfcItem[] }
  | { kind: "empty" | "unsupported" | "too-large" };

type Parsed = NfcItem | "empty" | "unsupported" | "too-large";

const ENCODINGS = ["utf-8", "utf-16be", "utf-16le"];

function decode(data: DataView, encoding = "utf-8"): string {
  // NDEF UTF-16 is big-endian unless a byte order mark says otherwise;
  // TextDecoder reads a bare "utf-16" as little-endian.
  const resolved = encoding === "utf-16"
    ? data.byteLength >= 2 && data.getUint16(0) === 0xfffe ? "utf-16le" : "utf-16be"
    : encoding;
  return new TextDecoder(ENCODINGS.includes(resolved) ? resolved : "utf-8", { fatal: true }).decode(data);
}

function formatOf(record: NfcRecord): NfcItem["format"] | null {
  switch (record.recordType) {
    case "text":
      return "nfc_text";
    case "mime":
      return record.mediaType?.toLowerCase().startsWith("text/") ? "nfc_text" : null;
    case "url":
    case "absolute-url":
      return "nfc_url";
    default:
      return null;
  }
}

function parse(record: NfcRecord): Parsed {
  if (record.recordType === "empty") return "empty";
  const format = formatOf(record);
  if (!format || !record.data) return "unsupported";
  if (record.data.byteLength > MAX_VALUE_BYTES) return "too-large";
  try {
    const rawValue = decode(record.data, record.encoding);
    return rawValue.trim() === "" ? "empty" : { rawValue, format };
  } catch {
    return "unsupported";
  }
}

// A smart poster wraps a link with titles and icons; only the link counts.
function expand(record: NfcRecord): readonly NfcRecord[] {
  if (record.recordType !== "smart-poster") return [record];
  try {
    const links = (record.toRecords?.() ?? []).slice(0, MAX_RECORDS).filter((nested) => nested.recordType === "url");
    return links.length ? links : [record];
  } catch {
    return [record];
  }
}

export function readRecords(records: readonly NfcRecord[]): NfcReading {
  const parsed = records.slice(0, MAX_RECORDS).flatMap(expand).slice(0, MAX_RECORDS).map(parse);
  const items = new Map<string, NfcItem>();
  for (const result of parsed) {
    if (typeof result !== "string" && !items.has(result.rawValue)) items.set(result.rawValue, result);
  }
  if (items.size) return { kind: "items", items: [...items.values()] };
  if (parsed.includes("too-large")) return { kind: "too-large" };
  return { kind: parsed.includes("unsupported") ? "unsupported" : "empty" };
}
