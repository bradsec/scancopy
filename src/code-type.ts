// Barcode-mode type lock: which formats the detector reads.
export const CODE_TYPE_KEY = "code-type-v1";

export const CODE_TYPES = ["all", "linear", "qr"] as const;
export type CodeType = typeof CODE_TYPES[number];

export const LINEAR_FORMATS = [
  "ean_13",
  "ean_8",
  "upc_a",
  "upc_e",
  "code_128",
  "code_39",
  "code_93",
  "itf",
  "codabar",
] as const;

// Data Matrix, PDF417, and Aztec are read only under All.
export const ALL_FORMATS = [...LINEAR_FORMATS, "qr_code", "data_matrix", "pdf417", "aztec"] as const;
export type CodeFormat = typeof ALL_FORMATS[number];

const FORMATS: Record<CodeType, readonly CodeFormat[]> = {
  all: ALL_FORMATS,
  linear: LINEAR_FORMATS,
  qr: ["qr_code"],
};

export function formatsFor(type: CodeType): readonly CodeFormat[] {
  return FORMATS[type];
}

export function nextCodeType(type: CodeType): CodeType {
  return CODE_TYPES[(CODE_TYPES.indexOf(type) + 1) % CODE_TYPES.length];
}

// A missing, unreadable, or unknown stored value reads as All.
export function readCodeType(storage: Pick<Storage, "getItem">): CodeType {
  let saved: string | null = null;
  try {
    saved = storage.getItem(CODE_TYPE_KEY);
  } catch {
    saved = null;
  }
  return CODE_TYPES.includes(saved as CodeType) ? saved as CodeType : "all";
}
