import type { SpeechUnit } from "./read-sentences.ts";

export type SpeechState = "idle" | "speaking" | "paused" | "error" | "unavailable";
export type SpeechUtterance = {
  text: string;
  voice?: { lang: string } | null;
  onstart?: () => void;
  onend?: () => void;
  onerror?: () => void;
};
export type SpeechEngine = {
  speak(utterance: SpeechUtterance): void;
  cancel(): void;
  pause(): void;
  resume(): void;
  getVoices(): { lang: string }[];
  // Subscribes to voice list changes; returns the unsubscribe function.
  onVoicesChanged?(listener: () => void): () => void;
  paused?: boolean;
};

// Some browsers fill the voice list after the first getVoices() call. One
// short wait keeps the first tap from reporting speech as unavailable.
const VOICE_WAIT_MS = 1000;

export class ReadSpeech {
  private engine: SpeechEngine;
  private changed: (state: SpeechState, index: number, error?: string) => void;
  private utterance: (text: string) => SpeechUtterance;
  private units: readonly SpeechUnit[] = [];
  private index = 0;
  private generation = 0;
  private state: SpeechState = "idle";
  private restartOnResume = false;

  constructor(
    engine: SpeechEngine,
    changed: (state: SpeechState, index: number, error?: string) => void,
    utterance: (text: string) => SpeechUtterance = (text) => new SpeechSynthesisUtterance(text) as unknown as SpeechUtterance,
  ) {
    this.engine = engine;
    this.changed = changed;
    this.utterance = utterance;
  }

  start(units: readonly SpeechUnit[]): void {
    this.stop();
    this.units = units;
    this.index = 0;
    this.restartOnResume = false;
    if (!units.length) return;
    if (this.engine.getVoices().length) { this.next(); return; }
    if (!this.engine.onVoicesChanged) { this.unavailable(); return; }
    const generation = this.generation;
    let settled = false;
    let unsubscribe = (): void => undefined;
    const settle = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsubscribe();
      if (generation !== this.generation) return;
      if (this.engine.getVoices().length) this.next();
      else this.unavailable();
    };
    const timer = setTimeout(settle, VOICE_WAIT_MS);
    unsubscribe = this.engine.onVoicesChanged(settle);
    if (settled) unsubscribe();
  }

  private unavailable(): void {
    this.state = "unavailable";
    this.changed(this.state, this.index);
  }

  private next(): void {
    if (this.index >= this.units.length) { this.stop(); return; }
    const generation = this.generation;
    const utterance = this.utterance(this.units[this.index].text);
    const voices = this.engine.getVoices();
    utterance.voice = voices.find((voice) => /^en-AU$/i.test(voice.lang))
      ?? voices.find((voice) => /^en(?:-|$)/i.test(voice.lang)) ?? null;
    utterance.onstart = () => {
      if (generation !== this.generation) return;
      this.state = "speaking";
      this.changed(this.state, this.index);
    };
    utterance.onend = () => {
      if (generation !== this.generation) return;
      this.index++;
      this.next();
    };
    utterance.onerror = () => {
      if (generation !== this.generation) return;
      this.generation++;
      this.engine.cancel();
      this.state = "error";
      this.changed(this.state, this.index);
    };
    this.state = "speaking";
    try {
      this.engine.speak(utterance);
    } catch {
      this.generation++;
      this.engine.cancel();
      this.state = "error";
      this.changed(this.state, this.index);
    }
  }

  pause(): void {
    if (this.state !== "speaking") return;
    let paused = false;
    try {
      this.engine.pause();
      paused = this.engine.paused !== false;
    } catch { /* Resume from this sentence when pause fails. */ }
    if (!paused) {
      this.generation++;
      this.engine.cancel();
      this.restartOnResume = true;
    }
    this.state = "paused";
    this.changed(this.state, this.index);
  }

  resume(): void {
    if (this.state !== "paused") return;
    if (this.restartOnResume) {
      this.restartOnResume = false;
      this.next();
    } else this.engine.resume();
    this.state = "speaking";
    this.changed(this.state, this.index);
  }

  stop(): void {
    this.generation++;
    this.engine.cancel();
    this.units = [];
    this.restartOnResume = false;
    this.state = "idle";
    this.changed(this.state, this.index);
  }

  visibilityChange(hidden: boolean): void {
    if (hidden && (this.state === "speaking" || this.state === "paused")) this.stop();
  }
}
