import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { ReadSpeech, type SpeechEngine } from "../src/speech.ts";
import type { SpeechUnit } from "../src/read-sentences.ts";

const units: SpeechUnit[] = [
  { text: "First.", part: 1, block: 0, sentence: 0 },
  { text: "Second.", part: 1, block: 0, sentence: 1 },
];

function fixture(voices = [{ lang: "en-US" }, { lang: "en-AU" }]) {
  const spoken: { text: string; voice?: { lang: string }; onstart?: () => void; onend?: () => void; onerror?: () => void }[] = [];
  const calls: string[] = [];
  const engine: SpeechEngine = {
    speak: (utterance) => { spoken.push(utterance); calls.push("speak"); },
    cancel: () => { calls.push("cancel"); },
    pause: () => { calls.push("pause"); },
    resume: () => { calls.push("resume"); },
    getVoices: () => voices,
  };
  const states: { state: string; index: number; error?: string }[] = [];
  const speech = new ReadSpeech(engine, (state, index, error) => states.push({ state, index, error }),
    (text) => ({ text }));
  return { speech, spoken, calls, states, engine };
}

test("starts with an English voice and advances one sentence at a time", () => {
  const { speech, spoken, states } = fixture();
  speech.start(units);
  assert.deepEqual(spoken.map((item) => item.text), ["First."]);
  assert.equal(spoken[0].voice?.lang, "en-AU");
  spoken[0].onstart?.();
  assert.deepEqual(states.at(-1), { state: "speaking", index: 0, error: undefined });
  spoken[0].onend?.();
  assert.deepEqual(spoken.map((item) => item.text), ["First.", "Second."]);
  spoken[1].onstart?.();
  assert.equal(states.at(-1)?.index, 1);
  spoken[1].onend?.();
  assert.equal(states.at(-1)?.state, "idle");
});

test("pauses, resumes and stops without stale sentence advance", () => {
  const { speech, spoken, calls, states } = fixture();
  speech.start(units);
  spoken[0].onstart?.();
  speech.pause();
  assert.equal(states.at(-1)?.state, "paused");
  speech.resume();
  assert.equal(states.at(-1)?.state, "speaking");
  speech.stop();
  spoken[0].onend?.();
  assert.deepEqual(spoken.map((item) => item.text), ["First."]);
  assert.deepEqual(calls, ["cancel", "speak", "pause", "resume", "cancel"]);
  assert.equal(states.at(-1)?.state, "idle");
});

test("errors stop speech and visibility interruption cancels it", () => {
  const { speech, spoken, calls, states } = fixture();
  speech.start(units);
  spoken[0].onerror?.();
  assert.equal(states.at(-1)?.state, "error");
  speech.start(units);
  speech.visibilityChange(true);
  assert.equal(states.at(-1)?.state, "idle");
  assert.equal(calls.at(-1), "cancel");
});

test("no voice reports unavailable", () => {
  const { speech, spoken, states } = fixture([]);
  speech.start(units);
  assert.equal(spoken.length, 0);
  assert.equal(states.at(-1)?.state, "unavailable");
});

test("resumes current sentence when the engine ignores pause", () => {
  const { speech, spoken, calls, engine } = fixture();
  speech.start(units);
  spoken[0].onstart?.();
  // A device can ignore pause while still accepting the call.
  engine.paused = false;
  speech.pause();
  speech.resume();
  assert.deepEqual(spoken.map((item) => item.text), ["First.", "First."]);
  assert.deepEqual(calls, ["cancel", "speak", "pause", "cancel", "speak"]);
});

test("engine failure reports an error instead of advancing", () => {
  const { speech, engine, states } = fixture();
  engine.speak = () => { throw new Error("voice failed"); };
  speech.start(units);
  assert.equal(states.at(-1)?.state, "error");
});

test("waits once for late voices before reporting unavailable", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const voices: { lang: string }[] = [];
    const listeners: (() => void)[] = [];
    const { speech, spoken, states, engine } = fixture(voices);
    engine.onVoicesChanged = (listener) => { listeners.push(listener); return () => listeners.splice(listeners.indexOf(listener), 1); };
    speech.start(units);
    assert.equal(spoken.length, 0);
    assert.notEqual(states.at(-1)?.state, "unavailable");
    voices.push({ lang: "en-AU" });
    listeners[0]();
    assert.equal(spoken[0]?.text, "First.");
    assert.equal(listeners.length, 0);

    const late = fixture([]);
    const lateListeners: (() => void)[] = [];
    late.engine.onVoicesChanged = (listener) => { lateListeners.push(listener); return () => lateListeners.splice(lateListeners.indexOf(listener), 1); };
    late.speech.start(units);
    mock.timers.tick(5000);
    assert.equal(late.states.at(-1)?.state, "unavailable");
    assert.equal(lateListeners.length, 0);

    const stopped = fixture([]);
    stopped.engine.onVoicesChanged = () => () => undefined;
    stopped.speech.start(units);
    stopped.speech.stop();
    mock.timers.tick(5000);
    assert.equal(stopped.states.at(-1)?.state, "idle");
  } finally {
    mock.timers.reset();
  }
});
