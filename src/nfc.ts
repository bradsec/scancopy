import type { NfcRecord } from "./nfc-records.ts";

// Web NFC is not in the TypeScript DOM lib. Only reading is declared: the app
// never writes tags or reads their serial numbers.
interface NdefReader extends EventTarget {
  scan(options: { signal: AbortSignal }): Promise<void>;
}
type NdefReadingEvent = Event & { message: { records: readonly NfcRecord[] } };

export type NfcFailure = "denied" | "off" | "no-nfc" | "failed";

export interface NfcHandlers {
  onReading(records: readonly NfcRecord[]): void;
  onReadError(): void;
}

function readerClass(): (new () => NdefReader) | undefined {
  return (globalThis as { NDEFReader?: new () => NdefReader }).NDEFReader;
}

export function nfcSupported(): boolean {
  return readerClass() !== undefined;
}

function classify(error: unknown): NfcFailure {
  switch (error instanceof Error || error instanceof DOMException ? error.name : "") {
    case "NotAllowedError":
      return "denied";
    case "NotReadableError":
      return "off";
    case "NotSupportedError":
      return "no-nfc";
    default:
      return "failed";
  }
}

export class NfcSession {
  #abort: AbortController | null = null;

  // scan() runs before the first await so it counts as part of the tap.
  async start(handlers: NfcHandlers): Promise<"scanning" | "stopped" | NfcFailure> {
    this.stop();
    const abort = new AbortController();
    const { signal } = abort;
    this.#abort = abort;
    try {
      const Reader = readerClass();
      if (!Reader) return "no-nfc";
      const reader = new Reader();
      reader.addEventListener("reading", (event) => handlers.onReading((event as NdefReadingEvent).message.records), { signal });
      reader.addEventListener("readingerror", () => handlers.onReadError(), { signal });
      await reader.scan({ signal });
    } catch (error) {
      return signal.aborted ? "stopped" : classify(error);
    }
    return signal.aborted ? "stopped" : "scanning";
  }

  stop(): void {
    this.#abort?.abort();
    this.#abort = null;
  }
}
