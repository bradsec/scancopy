import "./styles.css";
import { APP_NAME } from "./app-name.ts";
import { playBeep, unlockBeep } from "./beep.ts";
import { Camera, CameraError } from "./camera.ts";
import { getDetector, pickClosestToCentre, type Detection, type Detector } from "./decoder.ts";
import { ScanHistory, formatScanTime } from "./history.ts";
import { MESSAGES, S, formatName, type MessageKind } from "./strings.ts";

// Timing from DESIGN.md (Motion tokens).
const HINT_DELAY_MS = 8000;
const STATUS_HOLD_MS = 2000;
const DUR_BASE_MS = 200;
// Minimum gap between decode attempts: about 6 per second keeps phones cool
// while still finding a code well inside the 1 s target.
const DETECT_INTERVAL_MS = 160;
const RESCAN_COOLDOWN_MS = 2000;
const LONG_VALUE = 200;
const LARGE_VALUE_MAX = 24;

function $<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

const el = {
  live: $("live"),
  resultLive: $("result-live"),
  historyLive: $("history-live"),
  rowHint: $("row-hint"),
  message: $("message"),
  messageTitle: $("message-title"),
  messageText: $("message-text"),
  messagePlatform: $("message-platform"),
  messageSmall: $("message-small"),
  messagePrimary: $<HTMLButtonElement>("message-primary"),
  messageHistory: $<HTMLButtonElement>("message-history"),
  camera: $("camera"),
  cameraTitle: $("camera-title"),
  video: $<HTMLVideoElement>("video"),
  frame: $<HTMLCanvasElement>("frame"),
  viewfinder: $("viewfinder"),
  pill: $("pill"),
  ctrlLight: $<HTMLButtonElement>("ctrl-light"),
  ctrlHistory: $<HTMLButtonElement>("ctrl-history"),
  ctrlSwitch: $<HTMLButtonElement>("ctrl-switch"),
  result: $<HTMLDialogElement>("result"),
  resultHeadingSr: $("result-heading-sr"),
  resultFormat: $("result-format"),
  resultValue: $<HTMLTextAreaElement>("result-value"),
  resultStatus: $("result-status"),
  resultStatusIcon: document.getElementById("result-status-icon") as unknown as SVGUseElement,
  resultStatusText: $("result-status-text"),
  btnCopy: $<HTMLButtonElement>("btn-copy"),
  btnScanAgain: $<HTMLButtonElement>("btn-scan-again"),
  history: $<HTMLDialogElement>("history"),
  historyTitle: $("history-title"),
  historyCount: $("history-count"),
  historyOff: $("history-off"),
  historyEmpty: $("history-empty"),
  historyList: $<HTMLUListElement>("history-list"),
  historyActions: $("history-actions"),
  btnClearAll: $<HTMLButtonElement>("btn-clear-all"),
  btnCloseHistory: $<HTMLButtonElement>("btn-close-history"),
  historyConfirm: $("history-confirm"),
  confirmText: $("confirm-text"),
  btnCancelClear: $<HTMLButtonElement>("btn-cancel-clear"),
  btnConfirmClear: $<HTMLButtonElement>("btn-confirm-clear"),
};

const camera = new Camera(el.video);
const scans = new ScanHistory();
const frameContext = el.frame.getContext("2d", { alpha: false, willReadFrequently: true });

const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(ua);

let detector: Detector | null = null;
let detectorPromise: Promise<Detector> | null = null;

let messageKind: MessageKind = "start";
let starting = false;
let switching = false;
let resumeOnReturn = false;
let loopToken = 0;
let lastDetect = 0;
let hintTimer = 0;
let pillTimer = 0;
let liveTimer = 0;
let historyOrigin: "camera" | "message" = "camera";
let current: { value: string; format: string } | null = null;
// After Scan again, the code just read is usually still in frame. Ignore it
// briefly so the user has time to aim at the next one.
let ignoredValue: string | null = null;
let ignoreUntil = 0;

type CopyState = "copied" | "not-copied" | "failed";

// ---------------------------------------------------------------------------
// Shared helpers

function announce(text: string): void {
  // Content outside an open modal dialog is inert, so a modal gets its own
  // status region.
  const target = el.result.open ? el.resultLive : el.history.open ? el.historyLive : el.live;
  // Clearing first makes a repeated message count as a change.
  for (const region of [el.live, el.resultLive, el.historyLive]) region.textContent = "";
  window.clearTimeout(liveTimer);
  liveTimer = window.setTimeout(() => {
    target.textContent = text;
  }, 100);
}

// Grows a read-only value field to its content; CSS caps it at 40vh, after
// which it scrolls. (field-sizing: content is not in iOS 17 Safari.)
function fitToContent(field: HTMLTextAreaElement): void {
  field.style.setProperty("height", "auto");
  const borders = field.offsetHeight - field.clientHeight;
  field.style.setProperty("height", `${field.scrollHeight + borders}px`);
}

// Puts the full value in focus, selected, for keyboard and switch users
// when the clipboard refuses a write.
function selectForManualCopy(field: HTMLTextAreaElement): void {
  field.focus();
  field.setSelectionRange(0, field.value.length);
}

async function copyText(text: string): Promise<boolean> {
  if (!navigator.clipboard?.writeText) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function loadDetector(): Promise<Detector> {
  detectorPromise ??= getDetector().then((d) => (detector = d));
  return detectorPromise;
}

async function closeDialog(dialog: HTMLDialogElement): Promise<void> {
  if (!dialog.open) return;
  dialog.classList.add("closing");
  await new Promise<void>((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      dialog.removeEventListener("animationend", done);
      resolve();
    };
    const timer = window.setTimeout(done, DUR_BASE_MS + 100);
    dialog.addEventListener("animationend", done);
  });
  dialog.classList.remove("closing");
  dialog.close();
}

function updateHistoryEntryPoints(): void {
  el.ctrlHistory.setAttribute("aria-label", S.CTRL_HISTORY_ARIA(scans.count));
  el.messageHistory.hidden = !(scans.available && scans.count > 0);
}

// ---------------------------------------------------------------------------
// Message screens (start, errors, paused)

function showMessage(kind: MessageKind, options: { focus?: boolean } = {}): void {
  stopLoop();
  messageKind = kind;
  el.message.dataset.kind = kind;
  const copy = MESSAGES[kind];
  el.camera.hidden = true;
  el.message.hidden = false;

  el.messageTitle.textContent = copy.title;
  el.messageText.textContent = copy.body;

  const platform = isIOS ? copy.ios : isAndroid ? copy.android : undefined;
  el.messagePlatform.hidden = !platform;
  el.messagePlatform.textContent = platform ?? "";
  el.messageSmall.hidden = !copy.small;
  el.messageSmall.textContent = copy.small ?? "";

  el.messagePrimary.hidden = copy.action === null;
  setPrimaryBusy(false);
  updateHistoryEntryPoints();
  if (options.focus !== false) el.messageTitle.focus();
}

function setPrimaryBusy(busy: boolean): void {
  const label = MESSAGES[messageKind].actionLabel ?? "";
  el.messagePrimary.textContent = busy ? S.START_BTN_BUSY : label;
  el.messagePrimary.setAttribute("aria-disabled", String(busy));
  el.messagePrimary.toggleAttribute("aria-busy", busy);
}

el.messagePrimary.addEventListener("click", () => {
  if (el.messagePrimary.getAttribute("aria-disabled") === "true") return;
  const action = MESSAGES[messageKind].action;
  if (action === "reload") {
    window.location.reload();
  } else if (action) {
    unlockBeep();
    void startCamera();
  }
});

el.messageHistory.addEventListener("click", () => openHistory("message"));

// ---------------------------------------------------------------------------
// Camera lifecycle

async function startCamera(options: { resuming?: boolean } = {}): Promise<void> {
  if (starting) return;
  starting = true;
  if (!el.message.hidden) setPrimaryBusy(true);
  const ready = loadDetector();

  let live: boolean;
  try {
    live = await camera.start();
  } catch (error) {
    starting = false;
    if (options.resuming) showMessage("paused");
    else showMessage(error instanceof CameraError ? error.kind : "failed");
    return;
  }
  starting = false;
  if (!live) {
    // A stop() during the start won and Camera released the stream. If the
    // page was hidden meanwhile and is back, resume now: the visibility
    // handler's restart was skipped while this start was pending.
    if (document.hidden) {
      resumeOnReturn = true;
    } else if (!resumePending() && !el.message.hidden) {
      setPrimaryBusy(false);
    }
    return;
  }

  if (document.hidden) {
    // The page went away while the permission prompt or start was pending.
    camera.stop();
    resumeOnReturn = true;
    return;
  }

  showCameraView();

  try {
    await ready;
  } catch {
    camera.stop();
    showMessage("no-scanner");
    return;
  }
  resumeScanning();
}

function showCameraView(): void {
  const wasHidden = el.camera.hidden;
  el.message.hidden = true;
  el.camera.hidden = false;
  updateCameraControls();
  if (!el.result.open && !el.history.open) {
    setPill(detector ? S.PILL_SCANNING : S.PILL_LOADING);
    // A visible control takes focus so keyboard users can see it; the live
    // region gives screen reader users the camera context.
    if (wasHidden) el.ctrlHistory.focus();
    announce(S.LIVE_CAMERA_ON);
  }
}

function updateCameraControls(): void {
  el.ctrlLight.hidden = !camera.torchSupported;
  el.ctrlLight.setAttribute("aria-pressed", String(camera.torchOn));
  // The name starts with the visible label (WCAG 2.5.3).
  const lightLabel = camera.torchOn ? S.CTRL_LIGHT_ON : S.CTRL_LIGHT;
  el.ctrlLight.setAttribute("aria-label", lightLabel);
  setControlLabel(el.ctrlLight, lightLabel);
  el.ctrlSwitch.hidden = camera.cameraCount < 2;
  updateHistoryEntryPoints();
}

function setControlLabel(button: HTMLButtonElement, text: string): void {
  const label = button.querySelector(".cam-ctrl-label");
  if (label) label.textContent = text;
}

function setPill(text: string): void {
  window.clearTimeout(pillTimer);
  el.pill.textContent = text;
}

function flashPill(text: string): void {
  const previous = el.pill.textContent ?? "";
  setPill(text);
  pillTimer = window.setTimeout(() => {
    el.pill.textContent = previous;
  }, STATUS_HOLD_MS);
}

// Starts or restarts live scanning if nothing covers the camera.
function resumeScanning(): void {
  if (el.camera.hidden || el.result.open || el.history.open) return;
  if (!camera.active) {
    void startCamera();
    return;
  }
  if (!detector) return;
  el.frame.hidden = true;
  el.video.hidden = false;
  el.viewfinder.classList.remove("locked");
  el.video.play().catch(() => {
    // play() can reject if the source changed meanwhile; the next start
    // call replaces the stream and plays again.
  });
  setPill(S.PILL_SCANNING);
  startLoop();
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    // A start or switch may still be pending; stop() makes it stale so its
    // stream is released on arrival instead of running in the background.
    const pending = starting || switching;
    if (!camera.active && !pending) return;
    resumeOnReturn = pending || (!el.camera.hidden && !el.result.open && !el.history.open);
    stopLoop();
    camera.stop();
    updateCameraControls();
    announce(S.LIVE_PAUSED);
  } else {
    resumePending();
  }
});

// Consumes a resume request once nothing is in flight. While a start or
// switch is pending the request stays set: that operation was made stale by
// the hide, and its settle path calls this again. Returns true if a restart
// began.
function resumePending(): boolean {
  if (!resumeOnReturn || document.hidden || starting || switching) return false;
  resumeOnReturn = false;
  void startCamera({ resuming: true });
  return true;
}

window.addEventListener("pagehide", () => {
  stopLoop();
  camera.stop();
});

// ---------------------------------------------------------------------------
// Detection loop

function startLoop(): void {
  const token = ++loopToken;
  window.clearTimeout(hintTimer);
  hintTimer = window.setTimeout(() => {
    setPill(camera.torchSupported ? S.PILL_HINT_LIGHT : S.PILL_HINT);
  }, HINT_DELAY_MS);
  scheduleTick(token);
}

function stopLoop(): void {
  loopToken++;
  window.clearTimeout(hintTimer);
}

function scheduleTick(token: number): void {
  if ("requestVideoFrameCallback" in el.video) {
    el.video.requestVideoFrameCallback(() => void tick(token));
  } else {
    requestAnimationFrame(() => void tick(token));
  }
}

async function tick(token: number): Promise<void> {
  if (token !== loopToken) return;
  const width = el.video.videoWidth;
  const height = el.video.videoHeight;
  const now = performance.now();
  if (!detector || !frameContext || !width || now - lastDetect < DETECT_INTERVAL_MS) {
    scheduleTick(token);
    return;
  }
  lastDetect = now;

  // Decode a canvas copy so the frozen frame and the corner points match.
  if (el.frame.width !== width || el.frame.height !== height) {
    el.frame.width = width;
    el.frame.height = height;
  }
  frameContext.drawImage(el.video, 0, 0, width, height);

  let found: Detection | undefined;
  try {
    const detections = (await detector.detect(el.frame)).filter(
      (d) => d.rawValue !== ignoredValue || performance.now() > ignoreUntil,
    );
    found = pickClosestToCentre(detections, width, height);
  } catch {
    found = undefined;
  }
  if (token !== loopToken) return;
  if (found) void onDetected(found);
  else scheduleTick(token);
}

function drawOutline(detection: Detection): void {
  const points = detection.cornerPoints;
  if (!frameContext || !points || points.length < 4) return;
  // Measured on the video, which is still visible and shares the canvas box.
  const rect = el.video.getBoundingClientRect();
  // object-fit: cover scales the canvas by the larger ratio.
  const scale = Math.max(rect.width / el.frame.width, rect.height / el.frame.height) || 1;
  frameContext.save();
  frameContext.lineJoin = "round";
  frameContext.beginPath();
  points.forEach((p, i) => (i === 0 ? frameContext.moveTo(p.x, p.y) : frameContext.lineTo(p.x, p.y)));
  frameContext.closePath();
  frameContext.strokeStyle = "#16181A";
  frameContext.lineWidth = 8 / scale;
  frameContext.stroke();
  frameContext.strokeStyle = "#FFD23F";
  frameContext.lineWidth = 4 / scale;
  frameContext.stroke();
  frameContext.restore();
}

async function onDetected(detection: Detection): Promise<void> {
  stopLoop();
  el.video.pause();
  drawOutline(detection);
  el.frame.hidden = false;
  el.video.hidden = true;
  el.viewfinder.classList.add("locked");
  setPill("");
  navigator.vibrate?.(40);
  playBeep();

  const value = detection.rawValue;
  const format = formatName(detection.format);
  current = { value, format };
  scans.add(value, detection.format);
  updateHistoryEntryPoints();

  const copied = await copyText(value);
  showResult(copied);
}

// ---------------------------------------------------------------------------
// Result sheet

function showResult(copied: boolean): void {
  if (!current) return;
  const { value, format } = current;
  el.resultHeadingSr.textContent = `${S.RESULT_HEADING_SR} `;
  el.resultFormat.textContent = format;
  el.resultValue.value = value;
  el.resultValue.classList.toggle("value-lg", [...value].length <= LARGE_VALUE_MAX);
  el.btnCopy.setAttribute("aria-label", S.BTN_COPY_ARIA(format));
  setCopyState(copied ? "copied" : "not-copied");

  if (!el.result.open) el.result.showModal();
  fitToContent(el.resultValue);
  el.resultValue.scrollTop = 0;
  (copied ? el.btnScanAgain : el.btnCopy).focus();

  if (value.length > LONG_VALUE) {
    announce(copied ? S.LIVE_RESULT_LONG_COPIED(format, value.length) : S.LIVE_RESULT_LONG_NOT_COPIED(format, value.length));
  } else {
    announce(copied ? S.LIVE_RESULT_COPIED(format, value) : S.LIVE_RESULT_NOT_COPIED(format, value));
  }
}

function setCopyState(state: CopyState): void {
  const icon = state === "copied" ? "#i-check" : state === "failed" ? "#i-alert" : "#i-info";
  el.resultStatusIcon.setAttribute("href", icon);
  el.resultStatus.dataset.state = state;
  el.resultStatusText.textContent =
    state === "copied" ? S.STATUS_COPIED : state === "failed" ? S.STATUS_COPY_FAILED : S.STATUS_NOT_COPIED;
  const copyIsPrimary = state !== "copied";
  el.btnCopy.classList.toggle("btn-primary", copyIsPrimary);
  el.btnCopy.classList.toggle("btn-secondary", !copyIsPrimary);
  el.btnScanAgain.classList.toggle("btn-primary", !copyIsPrimary);
  el.btnScanAgain.classList.toggle("btn-secondary", copyIsPrimary);
}

el.btnCopy.addEventListener("click", async () => {
  if (!current) return;
  // writeText runs inside the click handler, so iOS treats it as a gesture.
  const copied = await copyText(current.value);
  setCopyState(copied ? "copied" : "failed");
  announce(copied ? S.LIVE_COPY_OK : S.LIVE_COPY_FAIL);
  if (!copied) selectForManualCopy(el.resultValue);
});

window.addEventListener("resize", () => {
  if (el.result.open) fitToContent(el.resultValue);
});

async function scanAgain(): Promise<void> {
  unlockBeep();
  await closeDialog(el.result);
  ignoredValue = current?.value ?? null;
  ignoreUntil = performance.now() + RESCAN_COOLDOWN_MS;
  current = null;
  el.ctrlHistory.focus();
  resumeScanning();
}

el.btnScanAgain.addEventListener("click", () => void scanAgain());
el.result.addEventListener("cancel", (event) => {
  event.preventDefault();
  void scanAgain();
});

// ---------------------------------------------------------------------------
// Camera controls

el.ctrlLight.addEventListener("click", async () => {
  const next = !camera.torchOn;
  try {
    await camera.setTorch(next);
  } catch {
    flashPill(S.PILL_LIGHT_FAIL);
  }
  updateCameraControls();
});

el.ctrlSwitch.addEventListener("click", async () => {
  // One switch at a time; taps during a switch are ignored.
  if (switching || starting) return;
  switching = true;
  stopLoop();
  let position: number;
  try {
    position = await camera.switchCamera();
  } catch (error) {
    showMessage(error instanceof CameraError ? error.kind : "failed");
    return;
  } finally {
    switching = false;
  }
  // 0: the page was hidden mid-switch; resume now if it is already back.
  if (position === 0) {
    resumePending();
    return;
  }
  announce(S.LIVE_SWITCHED(position, camera.cameraCount));
  updateCameraControls();
  resumeScanning();
});

el.ctrlHistory.addEventListener("click", () => openHistory("camera"));

// ---------------------------------------------------------------------------
// History panel

function openHistory(origin: "camera" | "message"): void {
  historyOrigin = origin;
  if (origin === "camera") stopLoop();
  el.btnCloseHistory.textContent = origin === "camera" ? S.BTN_BACK_TO_SCAN : S.BTN_BACK_TO_SCAN_FROM_MSG;
  showHistoryActions();
  renderHistory();
  history.pushState({ panel: "history" }, "");
  el.history.showModal();
  el.history.querySelector(".panel-scroll")?.scrollTo(0, 0);
  el.historyTitle.focus();
}

function renderHistory(): void {
  const count = scans.count;
  el.historyCount.textContent = S.HISTORY_COUNT(count);
  el.historyCount.hidden = !scans.available || count === 0;
  el.historyOff.hidden = scans.available;
  el.historyEmpty.hidden = !scans.available || count > 0;
  el.historyList.hidden = !scans.available || count === 0;
  el.btnClearAll.hidden = !scans.available || count === 0;

  const rows = scans.entries.map((entry) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "row";
    button.setAttribute("aria-describedby", "row-hint");
    const valueEl = document.createElement("span");
    valueEl.className = "row-value";
    valueEl.textContent = entry.value;
    const meta = document.createElement("span");
    meta.className = "row-meta";
    const metaText = S.HISTORY_ROW_META(formatName(entry.format), formatScanTime(entry.time));
    meta.textContent = metaText;
    button.append(valueEl, meta);
    button.addEventListener("click", () => void copyRow(button, meta, entry.value, metaText));
    item.append(button);
    return item;
  });
  el.historyList.replaceChildren(...rows);
}

function statusIcon(href: string): SVGSVGElement {
  const svgNs = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNs, "svg");
  svg.setAttribute("class", "icon icon-sm");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(svgNs, "use");
  use.setAttribute("href", href);
  svg.append(use);
  return svg;
}

const rowTimers = new WeakMap<HTMLElement, number>();

async function copyRow(row: HTMLElement, meta: HTMLElement, value: string, metaText: string): Promise<void> {
  const copied = await copyText(value);
  el.historyList.querySelector(".history-copy-fallback")?.remove();
  window.clearTimeout(rowTimers.get(row));
  meta.replaceChildren(statusIcon(copied ? "#i-check" : "#i-alert"), copied ? S.HISTORY_ROW_COPIED : S.HISTORY_ROW_FAILED);
  meta.dataset.state = copied ? "copied" : "failed";
  announce(copied ? S.LIVE_ROW_COPIED : S.LIVE_ROW_FAILED);
  if (!copied) {
    // The row clamps the value to two lines; this field holds all of it.
    const fallback = document.createElement("textarea");
    fallback.className = "value-label history-copy-fallback";
    fallback.readOnly = true;
    fallback.rows = 1;
    fallback.spellcheck = false;
    fallback.setAttribute("aria-label", S.HISTORY_ROW_FALLBACK_LABEL);
    fallback.value = value;
    row.after(fallback);
    fitToContent(fallback);
    selectForManualCopy(fallback);
  }
  if (copied) {
    rowTimers.set(
      row,
      window.setTimeout(() => {
        meta.textContent = metaText;
        delete meta.dataset.state;
      }, STATUS_HOLD_MS),
    );
  }
}

function showHistoryActions(): void {
  el.historyConfirm.hidden = true;
  el.historyActions.hidden = false;
}

el.btnClearAll.addEventListener("click", () => {
  el.confirmText.textContent = S.CONFIRM_CLEAR(scans.count);
  el.historyActions.hidden = true;
  el.historyConfirm.hidden = false;
  el.btnCancelClear.focus();
});

el.btnCancelClear.addEventListener("click", () => {
  showHistoryActions();
  el.btnClearAll.focus();
});

el.btnConfirmClear.addEventListener("click", () => {
  if (!scans.clear()) {
    // Storage refused the removal: say so in the confirm bar, keep the list,
    // and leave Clear in place to retry.
    el.confirmText.textContent = S.CLEAR_FAILED;
    announce(S.CLEAR_FAILED);
    el.btnCancelClear.focus();
    return;
  }
  showHistoryActions();
  renderHistory();
  updateHistoryEntryPoints();
  announce(S.LIVE_CLEARED);
  el.btnCloseHistory.focus();
});

function requestCloseHistory(): void {
  // Closing through the history stack keeps the back button in step.
  if ((history.state as { panel?: string } | null)?.panel === "history") history.back();
  else void finishCloseHistory();
}

async function finishCloseHistory(): Promise<void> {
  await closeDialog(el.history);
  if (historyOrigin === "camera") {
    el.ctrlHistory.focus();
    resumeScanning();
  } else {
    if (el.messageHistory.hidden) el.messageTitle.focus();
    else el.messageHistory.focus();
  }
}

el.btnCloseHistory.addEventListener("click", requestCloseHistory);
el.history.addEventListener("cancel", (event) => {
  event.preventDefault();
  requestCloseHistory();
});
window.addEventListener("popstate", () => {
  if (el.history.open) void finishCloseHistory();
});

// ---------------------------------------------------------------------------
// Boot

document.addEventListener("pointerdown", unlockBeep, { once: true });
document.addEventListener("keydown", unlockBeep, { once: true });
document.addEventListener("pointerdown", () => document.documentElement.classList.remove("keyboard-input"));
document.addEventListener("keydown", () => document.documentElement.classList.add("keyboard-input"));

function fillStaticText(): void {
  document.querySelectorAll("[data-app-name]").forEach((node) => {
    node.textContent = APP_NAME;
  });
  el.cameraTitle.textContent = S.H1_SCANNER;
  el.messageHistory.textContent = S.HISTORY_LINK;
  el.ctrlLight.setAttribute("aria-label", S.CTRL_LIGHT);
  setControlLabel(el.ctrlLight, S.CTRL_LIGHT);
  setControlLabel(el.ctrlHistory, S.CTRL_HISTORY);
  el.ctrlSwitch.setAttribute("aria-label", S.CTRL_SWITCH_ARIA);
  setControlLabel(el.ctrlSwitch, S.CTRL_SWITCH);
  el.btnCopy.textContent = S.BTN_COPY;
  el.btnScanAgain.textContent = S.BTN_SCAN_AGAIN;
  el.historyTitle.textContent = S.HISTORY_TITLE;
  const [offTitle, offBody] = el.historyOff.querySelectorAll("p");
  offTitle.textContent = S.HISTORY_OFF_TITLE;
  offBody.textContent = S.HISTORY_OFF_BODY;
  const [emptyTitle, emptyBody] = el.historyEmpty.querySelectorAll("p");
  emptyTitle.textContent = S.HISTORY_EMPTY_TITLE;
  emptyBody.textContent = S.HISTORY_EMPTY_BODY;
  el.btnClearAll.textContent = S.BTN_CLEAR_ALL;
  el.btnCancelClear.textContent = S.BTN_CANCEL;
  el.btnConfirmClear.textContent = S.BTN_CLEAR;
  el.rowHint.textContent = S.HISTORY_ROW_HINT;
}

async function cameraPermissionGranted(): Promise<boolean> {
  try {
    const status = await navigator.permissions.query({ name: "camera" as PermissionName });
    return status.state === "granted";
  } catch {
    return false;
  }
}

async function boot(): Promise<void> {
  fillStaticText();
  if (!window.isSecureContext) {
    showMessage("insecure");
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    showMessage("unsupported");
    return;
  }
  // No focus move on first load: the page starts at the top anyway.
  showMessage("start", { focus: false });
  // Fetch the decoder while the user reads the start screen. A failure is
  // reported when the camera starts, not here.
  loadDetector().catch(() => undefined);
  if (await cameraPermissionGranted()) void startCamera();
}

void boot();
