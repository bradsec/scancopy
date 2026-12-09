let context: AudioContext | undefined;

export function unlockBeep(): void {
  try {
    context ??= new AudioContext();
    if (context.state !== "running") void context.resume().catch(() => undefined);
  } catch {
    // Audio is optional on browsers without a usable AudioContext.
  }
}

export function playBeep(): void {
  if (context?.state !== "running") return;

  try {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime;
    const end = start + 0.1;

    oscillator.frequency.value = 2700;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.15, start + 0.005);
    gain.gain.linearRampToValueAtTime(0, end);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(end);
  } catch {
    // Audio failure must never interrupt scan handling.
  }
}
