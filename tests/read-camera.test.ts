import { test } from "node:test";
import assert from "node:assert/strict";
import { Camera } from "../src/camera.ts";

function setup(getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>) {
  const video = { srcObject: null, videoWidth: 640, videoHeight: 480, play: async () => undefined } as unknown as HTMLVideoElement;
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { mediaDevices: { getUserMedia } } });
  const draw: unknown[] = [];
  (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage: (...args: unknown[]) => draw.push(args) }) }) };
  return { camera: new Camera(video), draw };
}

function stream() {
  const track = { stop: () => undefined, getCapabilities: () => ({ width: { max: 2560 }, height: { max: 1440 } }) };
  return { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream;
}

test("read start requests higher resolution and falls back to scan constraints", async () => {
  const requests: MediaStreamConstraints[] = [];
  const { camera } = setup(async (constraints) => { requests.push(structuredClone(constraints)); if (requests.length === 1) throw new DOMException("constraints", "OverconstrainedError"); return stream(); });
  assert.equal(await camera.start("read"), true);
  assert.equal((requests[0].video as MediaTrackConstraints).width?.ideal, 1920);
  assert.equal((requests[1].video as MediaTrackConstraints).width?.ideal, 1280);
});

test("permission denial does not retry camera access", async () => {
  let calls = 0;
  const { camera } = setup(async () => { calls++; throw new DOMException("denied", "NotAllowedError"); });
  await assert.rejects(camera.start("read"), { kind: "denied" });
  assert.equal(calls, 1);
});

test("takePhoto result wins, and rejection falls back to the video frame", async () => {
  const { camera, draw } = setup(async () => stream());
  await camera.start("read");
  const photo = new Blob(["photo"]);
  (globalThis as { ImageCapture?: unknown }).ImageCapture = class { takePhoto() { return Promise.resolve(photo); } };
  assert.equal(await camera.capturePhoto(), photo);
  (globalThis as { ImageCapture?: unknown }).ImageCapture = class { takePhoto() { return Promise.reject(Error("unsupported")); } };
  const fallback = await camera.capturePhoto();
  assert.equal(fallback instanceof Blob, false);
  assert.equal(draw.length, 1);
});

test("stale read start cannot replace a newer stream", async () => {
  let release: ((value: MediaStream) => void) | undefined;
  const { camera } = setup(async () => new Promise((resolve) => { if (!release) release = resolve; else resolve(stream()); }));
  const first = camera.start("read");
  const second = camera.start();
  release?.(stream());
  assert.equal(await first, false);
  assert.equal(await second, true);
});

test("photo timeout and failed stream use the expected fallback paths", async () => {
  const { camera } = setup(async () => stream());
  await camera.start("read");
  (globalThis as { ImageCapture?: unknown }).ImageCapture = class { takePhoto() { return new Promise(() => undefined); } };
  const fallback = await camera.capturePhoto();
  assert.equal(fallback instanceof Blob, false);
  const failed = setup(async () => { throw Error("camera failed"); }).camera;
  await assert.rejects(failed.start("read"));
});

test("read profile requests higher advertised camera capability", async () => {
  const applied: MediaTrackConstraints[] = [];
  const track = { stop: () => undefined, getCapabilities: () => ({ width: { max: 2560 }, height: { max: 1440 } }), applyConstraints: async (constraints: MediaTrackConstraints) => { applied.push(constraints); } };
  const { camera } = setup(async () => ({ getTracks: () => [track], getVideoTracks: () => [track] }) as unknown as MediaStream);
  await camera.start("read");
  assert.deepEqual(applied, [{ width: { ideal: 2560 }, height: { ideal: 1440 } }]);
});

test("read stream remains usable when capability lookup fails", async () => {
  const track = { stop: () => undefined, getCapabilities: () => { throw Error("unsupported"); }, applyConstraints: async () => undefined };
  const { camera } = setup(async () => ({ getTracks: () => [track], getVideoTracks: () => [track] }) as unknown as MediaStream);
  assert.equal(await camera.start("read"), true);
});
