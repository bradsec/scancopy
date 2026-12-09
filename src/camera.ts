export type CameraErrorKind = "denied" | "no-camera" | "busy" | "failed";

export class CameraError extends Error {
  constructor(readonly kind: CameraErrorKind, cause?: unknown) {
    super(kind, { cause });
  }
}

function classify(error: unknown): CameraErrorKind {
  const name = error instanceof DOMException || error instanceof Error ? error.name : "";
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return "denied";
    case "NotFoundError":
    case "OverconstrainedError":
      return "no-camera";
    case "NotReadableError":
    case "AbortError":
      return "busy";
    default:
      return "failed";
  }
}

// torch is not in the TypeScript DOM lib yet.
type TorchCapabilities = MediaTrackCapabilities & { torch?: boolean };
type TorchConstraintSet = MediaTrackConstraintSet & { torch?: boolean };

export class Camera {
  #video: HTMLVideoElement;
  #stream: MediaStream | null = null;
  #torchOn = false;
  // Bumped by every start() and stop(). A start whose stream arrives after a
  // newer start or a stop is stale: its stream is stopped, never kept.
  #generation = 0;

  constructor(video: HTMLVideoElement) {
    this.#video = video;
  }

  get active(): boolean {
    return this.#stream !== null;
  }

  get torchOn(): boolean {
    return this.#torchOn;
  }

  get #track(): MediaStreamTrack | null {
    return this.#stream?.getVideoTracks()[0] ?? null;
  }

  // Resolves true when this call's stream is now live, false when a newer
  // start() or a stop() superseded it while it was pending.
  async start(): Promise<boolean> {
    this.stop();
    const generation = this.#generation;
    const video: MediaTrackConstraints = { facingMode: { ideal: "environment" } };
    video.width = { ideal: 1280 };
    video.height = { ideal: 720 };

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
    } catch (error) {
      if (generation !== this.#generation) return false;
      throw new CameraError(classify(error), error);
    }
    if (generation !== this.#generation) {
      stream.getTracks().forEach((track) => track.stop());
      return false;
    }
    this.#stream = stream;
    this.#video.srcObject = stream;
    try {
      await this.#video.play();
    } catch (error) {
      if (generation !== this.#generation) return false;
      this.stop();
      throw new CameraError("failed", error);
    }
    return generation === this.#generation;
  }

  stop(): void {
    this.#generation++;
    this.#stream?.getTracks().forEach((track) => track.stop());
    this.#stream = null;
    this.#torchOn = false;
    this.#video.srcObject = null;
  }

  get torchSupported(): boolean {
    const track = this.#track;
    if (!track || typeof track.getCapabilities !== "function") return false;
    return (track.getCapabilities() as TorchCapabilities).torch === true;
  }

  async setTorch(on: boolean): Promise<void> {
    const track = this.#track;
    if (!track) throw new Error("No active camera");
    const set: TorchConstraintSet = { torch: on };
    await track.applyConstraints({ advanced: [set] });
    this.#torchOn = on;
  }

}
