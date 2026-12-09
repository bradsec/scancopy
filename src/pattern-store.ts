import { getStorage } from "./history.ts";
import { parseStore, patternKey, pushRecent, type Pattern } from "./patterns.ts";

// Not derived from the app name, so a rename keeps saved patterns.
// Storage keys predate the scancopy rename; keep them for existing user data.
const STORAGE_KEY = "text-patterns-v1";

// Recent patterns (newest first) and the last active one. Without storage
// it still works for the session but saves nothing.
export class PatternStore {
  readonly available: boolean;
  #storage: Storage | null;
  #recent: Pattern[];
  #last: Pattern | null;

  constructor() {
    this.#storage = getStorage();
    this.available = this.#storage !== null;
    let raw: string | null = null;
    try {
      raw = this.#storage?.getItem(STORAGE_KEY) ?? null;
    } catch {
      raw = null;
    }
    const data = parseStore(raw);
    this.#recent = data.recent;
    this.#last = data.last;
  }

  get recent(): readonly Pattern[] {
    return this.#recent;
  }

  get last(): Pattern | null {
    return this.#last;
  }

  use(pattern: Pattern): void {
    this.#recent = pushRecent(this.#recent, pattern);
    this.#last = pattern;
    this.#write();
  }

  remove(pattern: Pattern): void {
    const key = patternKey(pattern);
    this.#recent = this.#recent.filter((p) => patternKey(p) !== key);
    if (this.#last && patternKey(this.#last) === key) this.#last = null;
    this.#write();
  }

  #write(): void {
    if (!this.#storage) return;
    try {
      this.#storage.setItem(STORAGE_KEY, JSON.stringify({ recent: this.#recent, last: this.#last }));
    } catch {
      // Quota or privacy mode refused the write; the session copy stays.
    }
  }
}
