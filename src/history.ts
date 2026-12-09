import { S } from "./strings.ts";

export interface HistoryEntry {
  value: string;
  format: string;
  time: number;
  // Text-mode entries only: the human label of the pattern that matched.
  pattern?: string;
}

// Not derived from the app name, so a rename keeps existing history.
// Storage keys predate the scancopy rename; keep them for existing user data.
const STORAGE_KEY = "scan-history-v1";
export const HISTORY_CAP = 50;

export function getStorage(): Storage | null {
  try {
    const storage = window.localStorage;
    const probe = "storage-probe";
    storage.setItem(probe, "1");
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

function isEntry(item: unknown): item is HistoryEntry {
  if (typeof item !== "object" || item === null) return false;
  const entry = item as Record<string, unknown>;
  return (
    typeof entry.value === "string" &&
    typeof entry.format === "string" &&
    typeof entry.time === "number" &&
    (entry.pattern === undefined || typeof entry.pattern === "string") &&
    // Finite numbers outside the Date range would make formatting throw.
    !Number.isNaN(new Date(entry.time).getTime())
  );
}

export class ScanHistory {
  readonly available: boolean;
  #storage: Storage | null;
  #entries: HistoryEntry[] = [];

  constructor() {
    this.#storage = getStorage();
    this.available = this.#storage !== null;
    this.#entries = this.#read();
  }

  get entries(): readonly HistoryEntry[] {
    return this.#entries;
  }

  get count(): number {
    return this.#entries.length;
  }

  add(value: string, format: string, time = Date.now(), pattern?: string): void {
    // A repeat scan of the same code moves it to the top instead of
    // filling the list with duplicates.
    const rest = this.#entries.filter((e) => e.value !== value || e.format !== format);
    const entry: HistoryEntry = pattern === undefined ? { value, format, time } : { value, format, time, pattern };
    this.#entries = [entry, ...rest].slice(0, HISTORY_CAP);
    this.#write();
  }

  // Returns false, and keeps the list, when storage refuses the removal, so
  // the app never reports a clear that a reload would undo.
  clear(): boolean {
    if (this.#storage) {
      try {
        this.#storage.removeItem(STORAGE_KEY);
      } catch {
        return false;
      }
    }
    this.#entries = [];
    return true;
  }

  #read(): HistoryEntry[] {
    if (!this.#storage) return [];
    try {
      const raw = this.#storage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(isEntry).slice(0, HISTORY_CAP) : [];
    } catch {
      return [];
    }
  }

  #write(): void {
    if (!this.#storage) return;
    try {
      this.#storage.setItem(STORAGE_KEY, JSON.stringify(this.#entries));
    } catch {
      // Quota or a privacy mode refused the write. The entry stays in memory
      // for this session; there is nothing useful to show the user mid-scan.
    }
  }
}

export function formatScanTime(time: number, now = new Date()): string {
  const date = new Date(time);
  const clock = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(date);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
  if (time >= startOfToday) return S.TIME_TODAY(clock);
  if (time >= startOfYesterday) return S.TIME_YESTERDAY(clock);
  const day = new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  }).format(date);
  return `${day} ${clock}`;
}
