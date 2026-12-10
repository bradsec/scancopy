export type CameraErrorKind = "denied" | "no-camera" | "busy" | "failed";

export class CameraError extends Error {
  readonly kind: CameraErrorKind;
  constructor(kind: CameraErrorKind, cause?: unknown) {
    super(kind, { cause });
    this.kind = kind;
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

// torch and zoom are not in the TypeScript DOM lib yet.
type CameraCapabilities = MediaTrackCapabilities & {
  torch?: boolean;
  zoom?: { min: number; max: number };
};
type CameraConstraintSet = MediaTrackConstraintSet & { torch?: boolean; zoom?: number };
type CameraSettings = MediaTrackSettings & { zoom?: number };

export type ZoomRange = { min: number; max: number };

export class Camera {
  #video: HTMLVideoElement;
  #stream: MediaStream | null = null;
  #torchOn = false;
  // Last zoom applied to this stream; null until the first pinch.
  #zoom: number | null = null;
  #zoomNext: number | null = null;
  #zoomBusy = false;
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
  async start(profile: "scan" | "read" = "scan"): Promise<boolean> {
    this.stop();
    const generation = this.#generation;
    const video: MediaTrackConstraints = { facingMode: { ideal: "environment" } };
    video.width = { ideal: profile === "read" ? 1920 : 1280 };
    video.height = { ideal: profile === "read" ? 1080 : 720 };

    let stream: MediaStream;
    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
      } catch (error) {
        if (profile !== "read" || generation !== this.#generation || !(error instanceof Error) || error.name !== "OverconstrainedError") throw error;
        video.width = { ideal: 1280 };
        video.height = { ideal: 720 };
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
      }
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
      if (profile === "read") {
        const track = stream.getVideoTracks()[0];
        if (track && typeof track.getCapabilities === "function" && typeof track.applyConstraints === "function") {
          let capabilities: MediaTrackCapabilities = {};
          try { capabilities = track.getCapabilities(); }
          catch { /* The requested stream remains usable. */ }
          const width = capabilities.width?.max;
          const height = capabilities.height?.max;
          if (width && height && width > 1920 && height > 1080) {
            try { await track.applyConstraints({ width: { ideal: width }, height: { ideal: height } }); }
            catch { /* The 1920x1080 stream remains usable. */ }
          }
        }
      }
      await this.#video.play();
    } catch (error) {
      if (generation !== this.#generation) return false;
      this.stop();
      throw new CameraError("failed", error);
    }
    return generation === this.#generation;
  }

  async capturePhoto(): Promise<Blob | HTMLCanvasElement> {
    const track = this.#track;
    if (!track) throw new CameraError("no-camera");
    const ImageCaptureClass = (globalThis as typeof globalThis & { ImageCapture?: new (track: MediaStreamTrack) => { takePhoto?: () => Promise<Blob> } }).ImageCapture;
    if (ImageCaptureClass) {
      try {
        const capture = new ImageCaptureClass(track);
        if (typeof capture.takePhoto === "function") {
          let timer: ReturnType<typeof setTimeout> | undefined;
          const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Photo timed out")), 3000); });
          const photo = await Promise.race([capture.takePhoto(), timeout]).finally(() => clearTimeout(timer));
          if (photo.size > 0) return photo;
        }
      } catch { /* Frame capture remains available. */ }
    }
    const width = this.#video.videoWidth;
    const height = this.#video.videoHeight;
    if (!width || !height) throw new CameraError("failed");
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new CameraError("failed");
    context.drawImage(this.#video, 0, 0, width, height);
    return canvas;
  }

  stop(): void {
    this.#generation++;
    this.#stream?.getTracks().forEach((track) => track.stop());
    this.#stream = null;
    this.#torchOn = false;
    this.#zoom = null;
    this.#zoomNext = null;
    this.#video.srcObject = null;
  }

  get torchSupported(): boolean {
    const track = this.#track;
    if (!track || typeof track.getCapabilities !== "function") return false;
    return (track.getCapabilities() as CameraCapabilities).torch === true;
  }

  async setTorch(on: boolean): Promise<void> {
    await this.#apply(on, this.#zoom);
    this.#torchOn = on;
  }

  // The camera's own zoom range, or null when the track offers none.
  get zoomRange(): ZoomRange | null {
    const track = this.#track;
    if (!track || typeof track.getCapabilities !== "function") return null;
    const zoom = (track.getCapabilities() as CameraCapabilities).zoom;
    return zoom && zoom.max > zoom.min ? { min: zoom.min, max: zoom.max } : null;
  }

  get zoomLevel(): number {
    return this.#zoom ?? (this.#track?.getSettings() as CameraSettings | undefined)?.zoom ?? 1;
  }

  // Pinch moves fire faster than applyConstraints settles: keep one call in
  // flight and apply only the latest level after it.
  setZoom(level: number): void {
    this.#zoomNext = level;
    if (!this.#zoomBusy) void this.#drainZoom();
  }

  async #drainZoom(): Promise<void> {
    this.#zoomBusy = true;
    while (this.#zoomNext !== null) {
      const level = this.#zoomNext;
      const generation = this.#generation;
      this.#zoomNext = null;
      try {
        await this.#apply(this.#torchOn, level);
        if (generation === this.#generation) this.#zoom = level;
      } catch (error) {
        console.warn("Camera zoom failed", error);
      }
    }
    this.#zoomBusy = false;
  }

  // applyConstraints replaces the previous set, so torch and zoom go together.
  // An advanced set is all or nothing: leave out what was never changed.
  async #apply(torch: boolean, zoom: number | null): Promise<void> {
    const track = this.#track;
    if (!track) throw new Error("No active camera");
    const set: CameraConstraintSet = {};
    if (torch || this.#torchOn) set.torch = torch;
    if (zoom !== null) set.zoom = zoom;
    await track.applyConstraints({ advanced: [set] });
  }

}
