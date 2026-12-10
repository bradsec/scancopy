import "./styles.css";
import { APP_NAME } from "./app-name.ts";
import { playBeep, unlockBeep } from "./beep.ts";
import { Camera, CameraError } from "./camera.ts";
import { getDetectorFactory, type Detection, type Detector, type DetectorFactory } from "./decoder.ts";
import { codesInArea, coverTransform, placeMarkers, visibleMediaArea, type Box, type Point } from "./code-choice.ts";
import { CODE_TYPE_KEY, formatsFor, nextCodeType, readCodeType, type CodeType } from "./code-type.ts";
import { nextScanArea, readScanAreas, SCAN_AREA_KEY, type ScanAreas } from "./scan-area.ts";
import { ScanHistory, formatScanTime, type HistoryEntry } from "./history.ts";
import { TextReader } from "./ocr.ts";
import { readGuideCrop, cropReadStill } from "./read-crop.ts";
import { buildReadDocument, pageLines, structurePage, type MarkedWord, type ReadDocument, type ReadPart } from "./read-structure.ts";
import { assessFrame, assessRead, type FrameHint } from "./read-quality.ts";
import { ReadHistory, mergeHistory, readPreview, readText, type SavedRead } from "./read-history.ts";
import { sentenceChunks, speechUnits } from "./read-sentences.ts";
import { ReadSpeech, type SpeechEngine, type SpeechState } from "./speech.ts";
import { PatternStore } from "./pattern-store.ts";
import { matchCustomPattern } from "./pattern-matcher.ts";
import { confirmTextRead } from "./text-confirm.ts";
import { grayscaleContrast } from "./ocr-preprocess.ts";
import {
  LENGTH_MAX,
  LENGTH_MIN,
  buildPattern,
  characterSummary,
  findMatches,
  patternKey,
  patternLabel,
  patternTarget,
  pickNearest,
  type OcrLine,
  type Pattern,
  type PatternError,
  type PatternInput,
  type TextMatch,
} from "./patterns.ts";
import { MESSAGES, S, formatName, type MessageKind } from "./strings.ts";

// Timing from DESIGN.md (Motion tokens).
const HINT_DELAY_MS = 8000;
const STATUS_HOLD_MS = 2000;
const DUR_BASE_MS = 200;
// Minimum gap between decode attempts: about 6 per second keeps phones cool
// while still finding a code well inside the 1 s target.
const DETECT_INTERVAL_MS = 160;
const SCAN_PAUSE_MS = 1500;
const RESCAN_COOLDOWN_MS = 2000;
const LONG_VALUE = 200;
const LARGE_VALUE_MAX = 24;
// Double small text for OCR while keeping wide crops bounded.
const OCR_MAX_WIDTH = 1600;
const OCR_MAX_UPSCALE = 2;
// Space between a matched word and its outline, in video pixels.
const TEXT_OUTLINE_PAD = 6;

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
  cameraTop: $<HTMLElement>("camera-top"),
  cameraBottom: $<HTMLElement>("camera-bottom"),
  pill: $("pill"),
  ctrlLight: $<HTMLButtonElement>("ctrl-light"),
  ctrlHistory: $<HTMLButtonElement>("ctrl-history"),
  ctrlArea: $<HTMLButtonElement>("ctrl-area"),
  ctrlZoom: $<HTMLButtonElement>("ctrl-zoom"),
  zoomBadge: $("zoom-badge"),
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
  textStatus: $("text-status"),
  patternSummary: $("pattern-summary"),
  ocrProgress: $<HTMLProgressElement>("ocr-progress"),
  ctrlType: $<HTMLButtonElement>("ctrl-type"),
  ctrlTypeLabel: $("ctrl-type-label"),
  chooser: $<HTMLDialogElement>("chooser"),
  chooserLive: $("chooser-live"),
  chooserMarkers: $("chooser-markers"),
  chooserSheet: $("chooser-sheet"),
  chooserTitle: $("chooser-title"),
  chooserBody: $("chooser-body"),
  chooserList: $<HTMLUListElement>("chooser-list"),
  btnChooserAgain: $<HTMLButtonElement>("btn-chooser-again"),
  ctrlPattern: $<HTMLButtonElement>("ctrl-pattern"),
  ctrlPatternLabel: $("ctrl-pattern-label"),
  btnOcrRetry: $<HTMLButtonElement>("btn-ocr-retry"),
  modeBarcode: $<HTMLButtonElement>("mode-barcode"),
  modeText: $<HTMLButtonElement>("mode-text"),
  modeRead: $<HTMLButtonElement>("mode-read"),
  modeSwitch: $("mode-switch"),
  readBack: $<HTMLButtonElement>("read-back"),
  readShutter: $<HTMLButtonElement>("read-shutter"),
  readShutterLabel: $("read-shutter-label"),
  readProcessing: $<HTMLDialogElement>("read-processing"),
  readStage: $("read-stage"),
  readProgress: $<HTMLProgressElement>("read-progress"),
  readNote: $("read-note"),
  readCancel: $<HTMLButtonElement>("read-cancel"),
  readFailure: $<HTMLDialogElement>("read-failure"),
  readFailureTitle: $("read-failure-title"),
  readFailureReason: $("read-failure-reason"),
  readRetry: $<HTMLButtonElement>("read-retry"),
  readRetake: $<HTMLButtonElement>("read-retake"),
  readTipsTitle: $("read-tips-title"),
  readTipsText: $("read-tips-text"),
  readResult: $<HTMLDialogElement>("read-result"),
  readResultTitle: $("read-result-title"),
  readResultScroll: $("read-result-scroll"),
  readResultText: $("read-result-text"),
  readSafety: $("read-safety"),
  readSmaller: $<HTMLButtonElement>("read-smaller"),
  readLarger: $<HTMLButtonElement>("read-larger"),
  readAloud: $<HTMLButtonElement>("read-aloud"),
  readStop: $<HTMLButtonElement>("read-stop"),
  readShowCurrent: $<HTMLButtonElement>("read-show-current"),
  readSpeechStatus: $("read-speech-status"),
  readCopy: $<HTMLButtonElement>("read-copy"),
  readCopyStatus: $("read-copy-status"),
  readCopyFallback: $<HTMLTextAreaElement>("read-copy-fallback"),
  readDone: $<HTMLButtonElement>("read-done"),
  readResultLive: $("read-result-live"),
  readAddMore: $<HTMLButtonElement>("read-add-more"),
  readRetakePart: $<HTMLButtonElement>("read-retake-part"),
  readActions: $("read-actions"),
  readConfirm: $("read-confirm"),
  readConfirmText: $("read-confirm-text"),
  readKeep: $<HTMLButtonElement>("read-keep"),
  readSave: $<HTMLButtonElement>("read-save"),
  readDelete: $<HTMLButtonElement>("read-delete"),
  readSaveClose: $<HTMLButtonElement>("read-save-close"),
  readEndActions: $("read-end-actions"),
  readRowHint: $("read-row-hint"),
  readDiscard: $<HTMLButtonElement>("read-discard"),
  resultPattern: $("result-pattern"),
  patterns: $<HTMLDialogElement>("patterns"),
  patternsLive: $("patterns-live"),
  patternsTitle: $("patterns-title"),
  patternsLoad: $("patterns-load"),
  patternsLoadText: $("patterns-load-text"),
  patternsProgress: $<HTMLProgressElement>("patterns-progress"),
  patternsList: $("patterns-list"),
  patternsOff: $("patterns-off"),
  recentSection: $("recent-section"),
  recentTitle: $("recent-title"),
  recentEmpty: $("recent-empty"),
  recentList: $<HTMLUListElement>("recent-list"),
  chooseCode: $<HTMLButtonElement>("choose-code"),
  chooseDigits: $<HTMLButtonElement>("choose-digits"),
  advanced: $<HTMLDetailsElement>("advanced"),
  advancedSummary: $("advanced-summary"),
  chooseCustom: $<HTMLButtonElement>("choose-custom"),
  patternForm: $<HTMLFormElement>("pattern-form"),
  formTitle: $("form-title"),
  fieldPrefix: $("field-prefix"),
  fieldContains: $("field-contains"),
  fieldSuffix: $("field-suffix"),
  fieldChars: $("field-chars"),
  fieldLength: $("field-length"),
  fieldDigits: $("field-digits"),
  fieldRegex: $("field-regex"),
  inputPrefix: $<HTMLInputElement>("input-prefix"),
  inputContains: $<HTMLInputElement>("input-contains"),
  inputSuffix: $<HTMLInputElement>("input-suffix"),
  inputLength: $<HTMLInputElement>("input-length"),
  charsLetters: $<HTMLInputElement>("chars-letters"),
  charsNumbers: $<HTMLInputElement>("chars-numbers"),
  charsSymbols: $<HTMLInputElement>("chars-symbols"),
  charsSummary: $("summary-chars"),
  inputDigits: $<HTMLInputElement>("input-digits"),
  inputRegex: $<HTMLInputElement>("input-regex"),
  patternsActions: $("patterns-actions"),
  btnPatternsCancel: $<HTMLButtonElement>("btn-patterns-cancel"),
  btnPatternUse: $<HTMLButtonElement>("btn-pattern-use"),
};

const camera = new Camera(el.video);
const scans = new ScanHistory();
const reads = new ReadHistory();
const frameContext = el.frame.getContext("2d", { alpha: false, willReadFrequently: true });

const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(ua);

// The detector for the current type lock; one per type, built on first use.
let detector: Detector | null = null;
let detectorPromise: Promise<Detector> | null = null;
let makeDetector: DetectorFactory | null = null;
const detectors = new Map<CodeType, Detector>();
let codeType: CodeType = "all";
try {
  codeType = readCodeType(localStorage);
} catch {
  // Scanning still works when storage is blocked.
}

let messageKind: MessageKind = "start";
// Requested camera zoom, and the level a new stream starts at.
let zoomLevel = 1;
let zoomDefault = 1;
let starting = false;
let resumeOnReturn = false;
let loopToken = 0;
let lastDetect = 0;
let scanPauseTimer = 0;
let hintTimer = 0;
let pillTimer = 0;
let liveTimer = 0;
let historyOrigin: "camera" | "message" = "camera";
// listed: every value the chooser offered when this one was picked from it.
let current: { value: string; format: string; pattern?: string; listed?: string[] } | null = null;
// After Scan again, the code just read is usually still in frame. Ignore it
// briefly so the user has time to aim at the next one. After a chooser, every
// listed code is ignored, so a pick or dismissal does not reopen it at once.
let ignoredValues: string[] = [];
let ignoreUntil = 0;
// Codes the open chooser lists, in frame (video pixel) coordinates.
let chooserCodes: Detection[] = [];

type CopyState = "copied" | "not-copied" | "failed";

// Text mode state.
type Mode = "barcode" | "text" | "read";
type OcrState = "idle" | "loading" | "ready" | "failed";
type FormKind = PatternInput["kind"];
let mode: Mode = "barcode";
try {
  const saved = localStorage.getItem("scan-mode-v1");
  if (saved === "text" || saved === "read") mode = saved;
} catch { /* Mode still works without storage. */ }
let readToken = 0;
let readStill: HTMLCanvasElement | null = null;
let readDocument: ReadDocument | null = null;
// The read being built: one entry per photo, with its line texts for the
// next part's join. Not saved anywhere until T14 adds Save.
let readParts: ReadPart[] = [];
let readPartLines: string[][] = [];
// The camera is taking the next part of readParts (Add more or Retake part n).
let addingPart = false;
// readParts as last saved; arrays are replaced on change, so identity means
// the reader shows exactly what is in History. Save is on demand only (U3).
let readSavedParts: ReadPart[] | null = null;
// A saved read opened from History: no photo, Delete in place of Save.
let readOpened: SavedRead | null = null;
let readConfirmKind: "close" | "delete" = "close";
const READ_HINT_INTERVAL_MS = 300;
const READ_HINT_ANNOUNCE_MS = 4000;
const READ_HINT_WIDTH = 320;
let readHintTimer = 0;
let readHintLast: FrameHint | null = null;
let readHintAnnounced = "";
let readHintAnnouncedAt = 0;
const hintCanvas = document.createElement("canvas");
const hintContext = hintCanvas.getContext("2d", { alpha: false, willReadFrequently: true });
let speechTargets: HTMLElement[] = [];
let speechState: SpeechState = "idle";
let currentSpeechIndex = 0;
let userScrolledReader = false;
let speech: ReadSpeech | null = null;
let readSize = 2;
try {
  const saved = Number(localStorage.getItem("read-size-v1"));
  if (Number.isInteger(saved) && saved >= 1 && saved <= 5) readSize = saved;
} catch { /* Reading size still works without storage. */ }
let scanAreas: ScanAreas = { barcode: "1/1", text: "1/4" };
try {
  scanAreas = readScanAreas(localStorage);
} catch {
  // Scanning still works when storage is blocked.
}
const patternStore = new PatternStore();
let activePattern: Pattern | null = patternStore.last;
const reader = new TextReader();
let ocrState: OcrState = "idle";
let ocrPercent: number | null = null;
let ocrMilestoneAnnounced = false;
// One recognition at a time, even across loop restarts.
let ocrBusy = false;
// Matching a read failed (a custom pattern ran too slow or its worker
// failed). The text scanner itself is fine, so Pattern stays available
// beside Try again.
let matchFailed = false;
let candidate: ReturnType<typeof confirmTextRead>["candidate"] = null;
let textHintShown = false;
let patternsOpener: HTMLElement = el.ctrlPattern;
let patternsCloseMessage = "";
let formKind: FormKind = "code";
let editing: Pattern | null = null;
const ocrCanvas = document.createElement("canvas");
const ocrContext = ocrCanvas.getContext("2d", { alpha: false, willReadFrequently: true });
const areaCanvas = document.createElement("canvas");
const areaContext = areaCanvas.getContext("2d", { alpha: false });

// ---------------------------------------------------------------------------
// Shared helpers

function announce(text: string): void {
  // Content outside an open modal dialog is inert, so a modal gets its own
  // status region.
  const target = el.result.open
    ? el.resultLive
    : el.readResult.open
    ? el.readResultLive
    : el.chooser.open
      ? el.chooserLive
      : el.history.open
      ? el.historyLive
      : el.patterns.open
        ? el.patternsLive
        : el.live;
  // Clearing first makes a repeated message count as a change.
  for (const region of [el.live, el.resultLive, el.readResultLive, el.chooserLive, el.historyLive, el.patternsLive]) region.textContent = "";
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

// Rejects when the scanner cannot load or cannot build its all-formats
// detector, which the type-lock detectors fall back to.
function loadDetector(): Promise<Detector> {
  detectorPromise ??= getDetectorFactory().then((make) => {
    makeDetector = make;
    const all = make(formatsFor("all"));
    detectors.set("all", all);
    selectDetector();
    return all;
  });
  return detectorPromise;
}

function selectDetector(): void {
  if (!makeDetector) return;
  let next = detectors.get(codeType);
  if (!next) {
    try {
      next = makeDetector(formatsFor(codeType));
    } catch {
      // tick filters results by format, so the all-formats detector still
      // honours the lock.
      next = detectors.get("all");
    }
    if (next) detectors.set(codeType, next);
  }
  detector = next ?? null;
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
  el.ctrlHistory.setAttribute("aria-label", S.CTRL_HISTORY_ARIA(scans.count, reads.entries.length));
  el.messageHistory.hidden = !(scans.available && scans.count + reads.entries.length > 0);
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
    void startCamera({ pause: action === "resume" });
  }
});

el.messageHistory.addEventListener("click", () => openHistory("message"));

// ---------------------------------------------------------------------------
// Camera lifecycle

const cameraProfile = (): "scan" | "read" => mode === "read" ? "read" : "scan";

async function startCamera(
  { resuming = false, pause = resuming }: { resuming?: boolean; pause?: boolean } = {},
): Promise<void> {
  if (starting) return;
  starting = true;
  if (!el.message.hidden) setPrimaryBusy(true);
  const ready = mode === "read" ? Promise.resolve() : loadDetector();

  let live: boolean;
  const profile = cameraProfile();
  try {
    live = await camera.start(profile);
  } catch (error) {
    starting = false;
    if (resuming) showMessage("paused");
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
  if (profile !== cameraProfile()) {
    // The mode crossed into or out of Read while this start was pending.
    camera.stop();
    void startCamera({ resuming, pause });
    return;
  }

  // A new stream starts at the camera's default zoom; match it.
  zoomDefault = camera.zoomRange ? camera.zoomLevel : 1;
  zoomLevel = zoomDefault;
  el.camera.style.setProperty("--zoom", "1");
  showCameraView();
  if (pause) resumeScanning(true);

  try {
    await ready;
  } catch {
    camera.stop();
    showMessage("no-scanner");
    return;
  }
  if (camera.active) resumeScanning();
}

function showCameraView(): void {
  const wasHidden = el.camera.hidden;
  el.message.hidden = true;
  el.camera.hidden = false;
  sizeVideoCover();
  updateGuideBand();
  updateCameraControls();
  if (!el.result.open && !el.chooser.open && !el.history.open && !el.patterns.open && !readSheetOpen()) {
    if (mode === "text") setPill(textIdlePill());
    else if (mode === "read") setPill(ocrState === "loading" ? loadText() : readIdlePill());
    else setPill(detector ? barcodePill() : S.PILL_LOADING);
    // A visible control takes focus so keyboard users can see it; the live
    // region gives screen reader users the camera context.
    if (wasHidden) el.ctrlHistory.focus();
    if (mode === "barcode") announce(S.LIVE_CAMERA_ON);
    else if (activePattern) announce(S.LIVE_PATTERN_ACTIVE(patternTarget(activePattern)));
  }
}

function updateCameraControls(): void {
  el.ctrlLight.hidden = !camera.torchSupported;
  // A toggle keeps one name; aria-pressed and the filled circle carry the state.
  el.ctrlLight.setAttribute("aria-pressed", String(camera.torchOn));
  updateZoomControl();
  updateHistoryEntryPoints();
}

function setControlLabel(button: HTMLButtonElement, text: string): void {
  const label = button.querySelector(".cam-ctrl-label");
  if (label) label.textContent = text;
}

function setPill(text: string): void {
  window.clearTimeout(pillTimer);
  // Zero means no flashed status is waiting to be restored.
  pillTimer = 0;
  el.pill.textContent = el.history.open || el.patterns.open ? "" : scanPauseTimer ? S.PILL_GET_READY : text;
}

function barcodePill(): string {
  const full = scanAreas.barcode === "1/1";
  if (codeType === "linear") return full ? S.PILL_SCANNING_LINEAR : S.PILL_AREA_LINEAR;
  if (codeType === "qr") return full ? S.PILL_SCANNING_QR : S.PILL_AREA_QR;
  return full ? S.PILL_SCANNING : S.PILL_AREA;
}

function flashPill(text: string): void {
  const previous = el.pill.textContent ?? "";
  setPill(text);
  announce(text);
  pillTimer = window.setTimeout(() => {
    setPill(previous);
  }, STATUS_HOLD_MS);
}

// Starts or restarts live scanning if nothing covers the camera.
function resumeScanning(pause = false): void {
  if (el.camera.hidden || el.result.open || el.chooser.open || el.history.open || el.patterns.open) return;
  if (document.hidden) {
    if (pause) resumeOnReturn = true;
    return;
  }
  if (starting) return;
  if (!camera.active) {
    void startCamera({ pause });
    return;
  }
  if (pause) {
    stopLoop();
    showLiveVideo();
    setPill(S.PILL_GET_READY);
    scanPauseTimer = window.setTimeout(() => {
      scanPauseTimer = 0;
      resumeScanning();
    }, SCAN_PAUSE_MS);
    return;
  }
  if (scanPauseTimer) return;
  if (mode === "read") {
    showLiveVideo();
    if (ocrState === "idle") ensureOcr();
    setPill(ocrState === "loading" ? loadText() : readIdlePill());
    startReadHints();
    return;
  }
  if (mode === "text") {
    resumeText();
    return;
  }
  setPill(detector ? barcodePill() : S.PILL_LOADING);
  if (!detector) return;
  showLiveVideo();
  startLoop();
}

function readSheetOpen(): boolean {
  return el.readProcessing.open || el.readFailure.open || el.readResult.open;
}

// Leaves a Read sheet for the live view. A hide while the sheet was open
// stopped the camera without a resume request, so start it here.
function returnToLiveCamera(): void {
  showLiveVideo();
  if (!camera.active) void startCamera();
}

function showLiveVideo(): void {
  el.frame.hidden = true;
  el.video.hidden = false;
  el.viewfinder.classList.remove("locked");
  el.video.play().catch(() => {
    // play() can reject if the source changed meanwhile; the next start
    // call replaces the stream and plays again.
  });
}

function suspendCamera(): boolean {
  // A start may still be pending; stop() makes it stale so its
  // stream is released on arrival instead of running in the background.
  const pending = starting;
  if (!camera.active && !pending) return false;
  // A Read sheet restarts the camera itself when it returns to the live view.
  resumeOnReturn = pending || (!el.camera.hidden && !el.result.open && !el.chooser.open && !el.history.open && !readSheetOpen());
  stopLoop();
  camera.stop();
  return true;
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (speechState === "speaking" || speechState === "paused") announce(S.READ_STOPPED);
    speech?.visibilityChange(true);
    if (!suspendCamera()) return;
    updateCameraControls();
    announce(S.LIVE_PAUSED);
  } else {
    resumePending();
  }
});

// Consumes a resume request once nothing is in flight. While a start is
// pending the request stays set: the hide made it stale, and its settle path
// calls this again. Returns true if a restart began.
function resumePending(): boolean {
  if (!resumeOnReturn || document.hidden || starting) return false;
  resumeOnReturn = false;
  void startCamera({ resuming: true });
  return true;
}

window.addEventListener("pagehide", suspendCamera);
window.addEventListener("pageshow", (event) => {
  if (event.persisted) resumePending();
});

// ---------------------------------------------------------------------------
// Detection loop

function startLoop(): void {
  const token = ++loopToken;
  window.clearTimeout(hintTimer);
  textHintShown = false;
  hintTimer = window.setTimeout(() => {
    if (mode === "text") {
      textHintShown = true;
      setPill(S.TEXT_PILL_HINT);
      announce(S.LIVE_TEXT_HINT);
      return;
    }
    // Under a lock the likelier reason nothing reads is the lock itself.
    const hint = codeType === "linear"
      ? S.PILL_HINT_LINEAR
      : codeType === "qr"
        ? S.PILL_HINT_QR
        : scanAreas.barcode !== "1/1" ? S.PILL_AREA : camera.torchSupported ? S.PILL_HINT_LIGHT : S.PILL_HINT;
    setPill(hint);
    announce(hint);
  }, HINT_DELAY_MS);
  scheduleTick(token);
}

function stopLoop(): void {
  loopToken++;
  stopReadHints();
  window.clearTimeout(hintTimer);
  window.clearTimeout(scanPauseTimer);
  scanPauseTimer = 0;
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
  if (mode === "text") {
    await textTick(token);
    return;
  }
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

  const reduced = scanAreas.barcode !== "1/1";
  const crop = reduced ? guideCrop(width, height) : null;
  // At 1/1 only codes on screen count: object-fit: cover and digital zoom
  // hide much of the frame, and a code the user cannot see must not be
  // picked or offered.
  const visible = reduced
    ? null
    : visibleMediaArea(el.camera.getBoundingClientRect(), el.video.getBoundingClientRect(), width, height);
  if (reduced ? !crop || !areaContext : !visible) {
    scheduleTick(token);
    return;
  }
  if (crop && areaContext) {
    if (areaCanvas.width !== Math.ceil(crop.width)) areaCanvas.width = Math.ceil(crop.width);
    if (areaCanvas.height !== Math.ceil(crop.height)) areaCanvas.height = Math.ceil(crop.height);
    areaContext.drawImage(el.frame, crop.x, crop.y, crop.width, crop.height,
      0, 0, areaCanvas.width, areaCanvas.height);
  }

  // Back to frame coordinates from the guide crop.
  const toFrame = (found: Detection): Detection => {
    if (!crop) return found;
    const scaleX = crop.width / areaCanvas.width;
    const scaleY = crop.height / areaCanvas.height;
    const box = found.boundingBox;
    return {
      ...found,
      boundingBox: new DOMRect(crop.x + box.x * scaleX, crop.y + box.y * scaleY,
        box.width * scaleX, box.height * scaleY),
      cornerPoints: found.cornerPoints.map((point) => ({
        x: crop.x + point.x * scaleX,
        y: crop.y + point.y * scaleY,
      })) as Detection["cornerPoints"],
    };
  };

  let codes: Detection[] = [];
  try {
    const allowed: readonly string[] = formatsFor(codeType);
    const now = performance.now();
    // The format filter keeps the lock when the detector is the all-formats
    // fallback. Ignored values go before the count, so a cooldown after a
    // pick never leaves a one-item chooser.
    const detections = (await detector.detect(crop ? areaCanvas : el.frame)).filter(
      (d) => allowed.includes(d.format) && (!ignoredValues.includes(d.rawValue) || now > ignoreUntil),
    );
    const area = crop
      ? { x: 0, y: 0, width: areaCanvas.width, height: areaCanvas.height }
      : visible ?? { x: 0, y: 0, width, height };
    codes = codesInArea(detections, area).map(toFrame);
  } catch {
    codes = [];
  }
  if (token !== loopToken) return;
  if (codes.length > 1) openChooser(codes);
  else if (codes.length === 1) void onDetected(codes[0]);
  else scheduleTick(token);
}

function drawOutline(detection: Detection): void {
  const points = detection.cornerPoints;
  if (!points || points.length < 4) return;
  strokeOutline(points);
}

// Draws on the frozen frame in video pixels; object-fit: cover then maps it
// to the screen in either orientation.
function strokeOutline(points: readonly { x: number; y: number }[]): void {
  if (!frameContext) return;
  // Measured on whichever of the video and the frozen frame is showing; both
  // fill the same box at the same zoom.
  const rect = (el.video.hidden ? el.frame : el.video).getBoundingClientRect();
  // object-fit: cover scales the canvas by the larger ratio.
  const scale = Math.max(rect.width / el.frame.width, rect.height / el.frame.height) || 1;
  frameContext.save();
  frameContext.lineJoin = "round";
  frameContext.beginPath();
  points.forEach((p, i) => (i === 0 ? frameContext.moveTo(p.x, p.y) : frameContext.lineTo(p.x, p.y)));
  frameContext.closePath();
  // Matches --on-cam-accent and --cam-lock in styles.css.
  frameContext.strokeStyle = "#16181A";
  frameContext.lineWidth = 8 / scale;
  frameContext.stroke();
  frameContext.strokeStyle = "#FFD23F";
  frameContext.lineWidth = 4 / scale;
  frameContext.stroke();
  frameContext.restore();
}

function freezeFrame(): void {
  stopLoop();
  el.video.pause();
  el.frame.hidden = false;
  el.video.hidden = true;
  el.viewfinder.classList.add("locked");
  setPill("");
  navigator.vibrate?.(40);
  playBeep();
}

async function onDetected(detection: Detection): Promise<void> {
  drawOutline(detection);
  freezeFrame();
  await recordResult(detection, copyText(detection.rawValue));
}

async function recordResult(detection: Detection, copy: Promise<boolean>, listed?: string[]): Promise<void> {
  const value = detection.rawValue;
  current = { value, format: formatName(detection.format), listed };
  scans.add(value, detection.format);
  updateHistoryEntryPoints();
  showResult(await copy);
}

// ---------------------------------------------------------------------------
// Code chooser: two or more distinct codes in the guide

function openChooser(codes: Detection[]): void {
  freezeFrame();
  chooserCodes = codes;
  el.chooserTitle.textContent = S.CHOOSER_TITLE(codes.length);
  const rows = codes.map((code, i) => {
    const n = i + 1;
    const format = formatName(code.format);
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "row chooser-row";
    button.setAttribute("aria-label", S.CHOOSER_ROW_ARIA(n, format, code.rawValue));
    const text = document.createElement("span");
    text.className = "chooser-row-text";
    const tag = document.createElement("span");
    tag.className = "format-tag row-tag";
    tag.textContent = format;
    const value = document.createElement("span");
    value.className = "row-value";
    value.textContent = code.rawValue;
    text.append(tag, value);
    button.append(numberBadge(n), text);
    button.addEventListener("click", () => pickCode(code));
    item.append(button);
    return item;
  });
  el.chooserList.replaceChildren(...rows);
  el.chooserList.scrollTop = 0;
  el.chooser.showModal();
  layoutMarkers();
  el.chooserList.querySelector("button")?.focus();
}

function numberBadge(n: number): HTMLSpanElement {
  const badge = document.createElement("span");
  badge.className = "badge";
  badge.setAttribute("aria-hidden", "true");
  badge.textContent = String(n);
  return badge;
}

const SVG_NS = "http://www.w3.org/2000/svg";

// Outlines, number badges, and pointer targets over the frozen frame. They
// live in the dialog because showModal() makes the canvas inert. The frame
// is drawn with object-fit: cover plus the digital zoom, so its on-screen
// box maps video pixels to the screen.
function layoutMarkers(): void {
  if (!el.chooser.open) return;
  const map = coverTransform(el.frame.getBoundingClientRect(), el.frame.width, el.frame.height);
  if (!map) return;
  // The marker layer's padding holds the safe-area insets.
  const layer = el.chooserMarkers.getBoundingClientRect();
  const pad = getComputedStyle(el.chooserMarkers);
  const sheet = el.chooserSheet.getBoundingClientRect();
  // A side sheet (landscape phone) runs full height at the end edge.
  const side = sheet.top <= layer.top + 1 && sheet.left > layer.left;
  const region: Box = {
    left: layer.left + parseFloat(pad.paddingLeft),
    top: layer.top + parseFloat(pad.paddingTop),
    right: side ? sheet.left : layer.right - parseFloat(pad.paddingRight),
    bottom: side ? layer.bottom : sheet.top,
  };
  const shapes = chooserCodes.map((code) => {
    const points: readonly Point[] = code.cornerPoints?.length >= 4
      ? code.cornerPoints
      : boxCorners(code.boundingBox);
    return points.map(map);
  });
  const markers = placeMarkers(shapes, region);

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "chooser-outlines");
  const boxes: HTMLElement[] = [];
  const badges: HTMLElement[] = [];
  chooserCodes.forEach((code, i) => {
    if (code.cornerPoints?.length >= 4) {
      const points = shapes[i].map((p) => `${p.x},${p.y}`).join(" ");
      for (const kind of ["outline-edge", "outline-line"]) {
        const polygon = document.createElementNS(SVG_NS, "polygon");
        polygon.setAttribute("class", kind);
        polygon.setAttribute("points", points);
        svg.append(polygon);
      }
    }
    const { badge, box } = markers[i];
    const hit = document.createElement("div");
    hit.className = "marker-box";
    setBox(hit, box);
    boxes.push(hit);
    const target = document.createElement("div");
    target.className = "marker-badge";
    target.style.setProperty("--x", `${badge.x}px`);
    target.style.setProperty("--y", `${badge.y}px`);
    target.append(numberBadge(i + 1));
    badges.push(target);
    for (const node of [hit, target]) {
      node.addEventListener("pointerdown", () => target.classList.add("pressed"));
      for (const type of ["pointerup", "pointerleave", "pointercancel"]) {
        node.addEventListener(type, () => target.classList.remove("pressed"));
      }
      node.addEventListener("click", () => pickCode(code));
    }
  });
  // Larger boxes first, so a smaller code drawn later stays reachable.
  const area = (node: HTMLElement) => parseFloat(node.dataset.area ?? "0");
  boxes.sort((a, b) => area(b) - area(a));
  el.chooserMarkers.replaceChildren(svg, ...boxes, ...badges);
}

function boxCorners(box: { x: number; y: number; width: number; height: number }): Point[] {
  return [
    { x: box.x, y: box.y },
    { x: box.x + box.width, y: box.y },
    { x: box.x + box.width, y: box.y + box.height },
    { x: box.x, y: box.y + box.height },
  ];
}

function setBox(node: HTMLElement, box: Box): void {
  node.dataset.area = String((box.right - box.left) * (box.bottom - box.top));
  node.style.setProperty("--x", `${box.left}px`);
  node.style.setProperty("--y", `${box.top}px`);
  node.style.setProperty("--w", `${box.right - box.left}px`);
  node.style.setProperty("--h", `${box.bottom - box.top}px`);
}

// Runs inside the tap so the clipboard write counts as a user gesture.
function pickCode(code: Detection): void {
  if (!el.chooser.open || el.chooser.classList.contains("closing")) return;
  const copy = copyText(code.rawValue);
  const listed = chooserCodes.map((c) => c.rawValue);
  // No exit animation: the result sheet opens in the same frame.
  el.chooser.close();
  closeChooserContent();
  drawOutline(code);
  void recordResult(code, copy, listed);
}

function closeChooserContent(): void {
  chooserCodes = [];
  el.chooserMarkers.replaceChildren();
  el.chooserList.replaceChildren();
}

async function dismissChooser(): Promise<void> {
  if (!el.chooser.open || el.chooser.classList.contains("closing")) return;
  unlockBeep();
  const listed = chooserCodes.map((c) => c.rawValue);
  await closeDialog(el.chooser);
  closeChooserContent();
  ignoredValues = listed;
  ignoreUntil = performance.now() + RESCAN_COOLDOWN_MS;
  // A user who dismissed a chooser is the one most likely to lock a type next.
  el.ctrlType.focus();
  resumeScanning(true);
}

el.btnChooserAgain.addEventListener("click", () => void dismissChooser());
el.chooser.addEventListener("cancel", (event) => {
  event.preventDefault();
  void dismissChooser();
});
el.chooser.addEventListener("keydown", (event) => {
  if (event.key !== "Tab") return;
  const first = el.chooserList.querySelector("button");
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    el.btnChooserAgain.focus();
  } else if (!event.shiftKey && document.activeElement === el.btnChooserAgain) {
    event.preventDefault();
    first?.focus();
  }
});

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

  el.resultPattern.hidden = !current.pattern;
  el.resultPattern.textContent = current.pattern ? S.RESULT_TEXT_PATTERN(current.pattern) : "";

  if (!el.result.open) el.result.showModal();
  fitToContent(el.resultValue);
  el.resultValue.scrollTop = 0;
  (copied ? el.btnScanAgain : el.btnCopy).focus();

  if (current.pattern) {
    const pattern = current.pattern;
    if (value.length > LONG_VALUE) {
      const status = copied ? S.LIVE_TEXT_STATUS_COPIED : S.LIVE_TEXT_STATUS_NOT_COPIED;
      announce(S.LIVE_TEXT_MATCH_LONG(value.length, status, pattern));
    } else {
      announce(copied ? S.LIVE_TEXT_MATCH_COPIED(value, pattern) : S.LIVE_TEXT_MATCH_NOT_COPIED(value, pattern));
    }
  } else if (value.length > LONG_VALUE) {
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
  layoutMarkers();
});

async function scanAgain(): Promise<void> {
  // A second Scan again or Escape during the close animation would run after
  // the first cleared current, and so drop the rescan cooldown.
  if (el.result.classList.contains("closing")) return;
  unlockBeep();
  await closeDialog(el.result);
  ignoredValues = current ? [current.value, ...(current.listed ?? [])] : [];
  ignoreUntil = performance.now() + RESCAN_COOLDOWN_MS;
  current = null;
  el.ctrlHistory.focus();
  resumeScanning(true);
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

// Pinch zoom uses the camera's own zoom when the track offers it. Otherwise
// it scales the video and the frozen frame together: guideCrop and the
// outlines measure the video's on-screen box, so they follow the scale.
const DIGITAL_ZOOM_MAX = 4;
const ZOOM_BADGE_MS = 1200;
let zoomBadgeTimer = 0;
const pinchPoints = new Map<number, { x: number; y: number }>();
let pinchStart: { distance: number; zoom: number } | null = null;

function pinchDistance(): number {
  const [a, b] = [...pinchPoints.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function setZoom(level: number): void {
  const range = camera.zoomRange;
  if (range) {
    zoomLevel = Math.min(range.max, Math.max(range.min, level));
    camera.setZoom(zoomLevel);
  } else {
    zoomLevel = Math.min(DIGITAL_ZOOM_MAX, Math.max(1, level));
    el.camera.style.setProperty("--zoom", String(zoomLevel));
  }
  updateZoomControl();
  el.zoomBadge.textContent = S.CTRL_ZOOM_LABEL((zoomLevel / zoomDefault).toFixed(1));
  el.zoomBadge.classList.add("visible");
  window.clearTimeout(zoomBadgeTimer);
  zoomBadgeTimer = window.setTimeout(() => el.zoomBadge.classList.remove("visible"), ZOOM_BADGE_MS);
}

// Shown only while the zoom is off its default; tapping it goes back.
function updateZoomControl(): void {
  const level = (zoomLevel / zoomDefault).toFixed(1);
  const zoomed = level !== "1.0";
  if (!zoomed && document.activeElement === el.ctrlZoom) el.ctrlHistory.focus();
  el.ctrlZoom.hidden = !zoomed;
  setControlLabel(el.ctrlZoom, S.CTRL_ZOOM_LABEL(level));
  el.ctrlZoom.setAttribute("aria-label", S.CTRL_ZOOM_ARIA(level));
}

el.camera.addEventListener("pointerdown", (event) => {
  if (event.pointerType !== "touch") return;
  pinchPoints.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pinchPoints.size !== 2) return;
  const distance = pinchDistance();
  if (!distance) return;
  pinchStart = { distance, zoom: zoomLevel };
});

el.camera.addEventListener("pointermove", (event) => {
  if (!pinchPoints.has(event.pointerId)) return;
  pinchPoints.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (!pinchStart || pinchPoints.size !== 2) return;
  setZoom((pinchStart.zoom * pinchDistance()) / pinchStart.distance);
});

for (const type of ["pointerup", "pointercancel"] as const) {
  el.camera.addEventListener(type, (event) => {
    pinchPoints.delete(event.pointerId);
    if (pinchPoints.size < 2) pinchStart = null;
  });
}

el.ctrlZoom.addEventListener("click", () => setZoom(zoomDefault));

// Safari's own pinch gesture would zoom the whole page instead.
el.camera.addEventListener("gesturestart", (event) => event.preventDefault());

el.ctrlHistory.addEventListener("click", () => openHistory("camera"));
el.ctrlType.addEventListener("click", () => {
  codeType = nextCodeType(codeType);
  try {
    localStorage.setItem(CODE_TYPE_KEY, codeType);
  } catch {
    // Keep the setting for this page when storage is blocked.
  }
  selectDetector();
  renderMode();
  announce(S.LIVE_TYPE[codeType]);
  resumeScanning(true);
});
el.ctrlArea.addEventListener("click", () => {
  if (mode === "read") return;
  scanAreas[mode] = nextScanArea(scanAreas[mode]);
  try {
    localStorage.setItem(SCAN_AREA_KEY, JSON.stringify(scanAreas));
  } catch {
    // Keep the setting for this page when storage is blocked.
  }
  renderMode();
  announce(S.CTRL_AREA_ARIA(scanAreas[mode], S.AREA_NAMES[scanAreas[mode]]));
  resumeScanning(true);
});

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
  setPill("");
  el.history.querySelector(".panel-scroll")?.scrollTo(0, 0);
  el.historyTitle.focus();
}

function renderHistory(): void {
  const count = scans.count + reads.entries.length;
  el.historyCount.textContent = S.HISTORY_COUNT_MIXED(scans.count, reads.entries.length);
  el.historyCount.hidden = !scans.available || count === 0;
  el.historyOff.hidden = scans.available;
  el.historyEmpty.hidden = !scans.available || count > 0;
  el.historyList.hidden = !scans.available || count === 0;
  el.btnClearAll.hidden = !scans.available || count === 0;

  const rows = mergeHistory(scans.entries, reads.entries).map((row) => row.kind === "read" ? readRow(row.entry) : scanRow(row.entry));
  el.historyList.replaceChildren(...rows);
}

function readRow(entry: SavedRead): HTMLLIElement {
  const item = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "row";
  button.dataset.readId = entry.id;
  button.setAttribute("aria-describedby", "read-row-hint");
  const tag = document.createElement("span");
  tag.className = "format-tag row-tag text-tag";
  tag.textContent = S.HISTORY_READ_TAG;
  const title = document.createElement("span");
  title.className = "row-value row-title";
  title.textContent = entry.title;
  const preview = document.createElement("span");
  preview.className = "row-preview";
  preview.textContent = readPreview(entry);
  const meta = document.createElement("span");
  meta.className = "row-meta";
  meta.textContent = S.HISTORY_READ_META(formatScanTime(entry.time), entry.document.parts.length, entry.document.unclearWords, entry.truncated);
  button.append(tag, title, ...(preview.textContent ? [preview] : []), meta);
  button.addEventListener("click", () => openSavedRead(entry));
  item.append(button);
  return item;
}

function scanRow(entry: HistoryEntry): HTMLLIElement {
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
  const time = formatScanTime(entry.time);
  const metaText = entry.format === "text" && entry.pattern ? S.HISTORY_TEXT_DETAIL(entry.pattern, time) : time;
  meta.textContent = metaText;
  const tag = document.createElement("span");
  tag.className = entry.format === "text" ? "format-tag row-tag text-tag" : "format-tag row-tag";
  tag.textContent = formatName(entry.format);
  button.append(tag, valueEl, meta);
  button.addEventListener("click", () => void copyRow(button, meta, entry.value, metaText));
  item.append(button);
  return item;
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
  const question = S.CONFIRM_CLEAR_MIXED(scans.count, reads.entries.length);
  el.confirmText.textContent = question;
  el.historyActions.hidden = true;
  el.historyConfirm.hidden = false;
  el.btnCancelClear.focus();
  announce(question);
});

el.btnCancelClear.addEventListener("click", () => {
  showHistoryActions();
  el.btnClearAll.focus();
});

el.btnConfirmClear.addEventListener("click", () => {
  // Both stores are tried; if either refuses, the list shows what remains and
  // the bar says the clear failed (U7).
  const scansCleared = scans.clear();
  const readsCleared = !reads.available || reads.clear();
  if (!scansCleared || !readsCleared) {
    renderHistory();
    updateHistoryEntryPoints();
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
  // The camera can start behind a panel opened from the start screen.
  if (historyOrigin === "camera" || !el.camera.hidden) {
    el.ctrlHistory.focus();
    resumeScanning(true);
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
  if (el.history.open) {
    // A back gesture over a saved read leaves History too; close both.
    if (readOpened) closeSavedRead();
    void finishCloseHistory();
  }
  else if (el.patterns.open) void finishClosePatterns();
});

// ---------------------------------------------------------------------------
// Text mode: mode switch, OCR loading, recognition loop

function setMode(next: Mode): void {
  if (mode === next) return;
  const previous = mode;
  readToken++;
  readStill = null;
  ocrBusy = false;
  readParts = [];
  readPartLines = [];
  addingPart = false;
  mode = next;
  try { localStorage.setItem("scan-mode-v1", next); } catch { /* Mode remains usable. */ }
  stopLoop();
  candidate = null;
  renderMode();
  // Only Read uses a different stream profile; a restart between Barcode and
  // Text would flash the view and reset pinch zoom. A pending start checks
  // the profile when it settles.
  if (camera.active && (next === "read") !== (previous === "read")) {
    camera.stop();
    void startCamera();
  }
  if (next === "text") {
    if (ocrState === "idle") ensureOcr();
    if (!activePattern) {
      openPatterns(el.modeText);
      return;
    }
    if (ocrState === "ready") announce(S.LIVE_PATTERN_ACTIVE(patternTarget(activePattern)));
  }
  if (next === "read" && ocrState === "idle") ensureOcr();
  resumeScanning(true);
}

function renderMode(): void {
  el.camera.dataset.mode = mode;
  const area = mode === "read" ? "1/1" : scanAreas[mode];
  const [numerator, denominator] = area.split("/").map(Number);
  el.viewfinder.style.setProperty("--vf-ratio", String(numerator / denominator));
  el.ctrlArea.setAttribute("aria-label", S.CTRL_AREA_ARIA(area, S.AREA_NAMES[area]));
  setControlLabel(el.ctrlArea, S.CTRL_AREA_LABEL(area));
  el.modeBarcode.setAttribute("aria-pressed", String(mode === "barcode"));
  el.modeText.setAttribute("aria-pressed", String(mode === "text"));
  el.modeRead.setAttribute("aria-pressed", String(mode === "read"));
  el.ctrlArea.hidden = mode === "read";
  el.readShutter.hidden = mode !== "read" || ocrState === "failed";
  el.readShutter.disabled = ocrBusy || !camera.active;
  el.ctrlType.hidden = mode !== "barcode";
  el.ctrlTypeLabel.textContent = S.TYPE_CTRL(S.TYPE_LABELS[codeType]);
  el.ctrlType.setAttribute("aria-label", S.TYPE_ARIA[codeType]);
  el.ctrlType.toggleAttribute("data-locked", codeType !== "all");
  renderTextChrome();
  renderReadChrome();
  updateGuideBand();
}

function updateGuideBand(): void {
  if (el.camera.hidden) return;
  const top = el.cameraTop.getBoundingClientRect().bottom + 12;
  const bottom = el.cameraBottom.getBoundingClientRect().top - 12;
  const cameraTop = el.camera.getBoundingClientRect().top;
  el.viewfinder.style.setProperty("--vf-center", `${(top + bottom) / 2 - cameraTop}px`);
  el.viewfinder.style.setProperty("--vf-free-height", `${Math.max(0, bottom - top)}px`);
}

function sizeVideoCover(): void {
  // Safari can letterbox a live stream despite object-fit: cover.
  const width = el.video.videoWidth;
  const height = el.video.videoHeight;
  const viewWidth = el.camera.clientWidth;
  const viewHeight = el.camera.clientHeight;
  if (!width || !height || !viewWidth || !viewHeight) return;
  const scale = Math.max(viewWidth / width, viewHeight / height);
  el.video.style.setProperty("--video-width", `${width * scale}px`);
  el.video.style.setProperty("--video-height", `${height * scale}px`);
}

function updateCameraLayout(): void {
  sizeVideoCover();
  updateGuideBand();
}

const guideObserver = new ResizeObserver(updateGuideBand);
guideObserver.observe(el.cameraTop);
guideObserver.observe(el.cameraBottom);
el.video.addEventListener("loadedmetadata", sizeVideoCover);
el.video.addEventListener("resize", sizeVideoCover);
window.addEventListener("resize", updateCameraLayout);
window.addEventListener("orientationchange", updateCameraLayout);
window.visualViewport?.addEventListener("resize", updateCameraLayout);

function loadText(): string {
  return ocrPercent === null ? S.TEXT_LOAD : S.TEXT_LOAD_PERCENT(ocrPercent);
}

// Pill text in Text mode whenever recognition is not running.
function textIdlePill(): string {
  if (ocrState === "failed") return S.TEXT_LOAD_FAILED;
  if (ocrState !== "ready") return loadText();
  return activePattern ? S.TEXT_PILL_READY : S.PATTERN_CTRL_EMPTY;
}

function setProgress(bar: HTMLProgressElement): void {
  bar.hidden = ocrState !== "loading" || ocrPercent === null;
  bar.value = ocrPercent ?? 0;
}

function renderTextChrome(): void {
  const text = mode === "text";
  const label = activePattern ? patternLabel(activePattern) : null;
  el.ctrlPattern.hidden = !text || ocrState === "failed";
  el.btnOcrRetry.hidden = !text || (ocrState !== "failed" && !matchFailed);
  if (mode === "read") {
    el.readShutter.hidden = ocrState === "failed";
    el.btnOcrRetry.hidden = ocrState !== "failed";
  }
  el.ctrlPatternLabel.textContent = label ? S.PATTERN_CTRL(label) : S.PATTERN_CTRL_EMPTY;
  el.ctrlPattern.setAttribute("aria-label", label ? S.PATTERN_CTRL_ARIA(label) : S.PATTERN_CTRL_EMPTY);
  el.patternSummary.hidden = !label;
  el.patternSummary.textContent = activePattern ? S.PATTERN_SUMMARY(patternTarget(activePattern)) : "";
  setProgress(el.ocrProgress);
  el.textStatus.hidden = !text || el.patterns.open || (el.patternSummary.hidden && el.ocrProgress.hidden);

  const loading = ocrState === "loading";
  el.patternsLoad.hidden = !loading && ocrState !== "failed";
  el.patternsLoadText.textContent = loading ? loadText() : ocrState === "failed" ? S.TEXT_LOAD_FAILED : "";
  setProgress(el.patternsProgress);
}

// Loads the OCR worker, core, and language data the first time Text mode
// needs them, or again after a failure when the user taps Try again.
function ensureOcr(): void {
  if (ocrState === "loading" || ocrState === "ready") return;
  ocrState = "loading";
  ocrPercent = null;
  ocrMilestoneAnnounced = false;
  renderTextChrome();
  if (mode === "text" || mode === "read") setPill(loadText());
  announce(S.LIVE_TEXT_LOADING);
  reader
    .load((fraction) => {
      ocrPercent = Math.round(fraction * 100);
      renderTextChrome();
      if ((mode === "text" || mode === "read") && !el.camera.hidden) setPill(loadText());
      if (!ocrMilestoneAnnounced && ocrPercent >= 50 && ocrPercent < 100) {
        ocrMilestoneAnnounced = true;
        announce(S.LIVE_TEXT_PROGRESS(ocrPercent));
      }
    })
    .then(
      () => {
        ocrState = "ready";
        renderTextChrome();
        if (mode === "read") { setPill(readIdlePill()); return; }
        if (mode !== "text") return;
        setPill(textIdlePill());
        if (activePattern) announce(S.LIVE_TEXT_READY(patternTarget(activePattern)));
        resumeScanning();
      },
      () => {
        ocrState = "failed";
        ocrPercent = null;
        renderTextChrome();
        if (mode === "read") { setPill(S.TEXT_LOAD_FAILED); announce(S.LIVE_TEXT_FAILED); return; }
        if (mode !== "text") return;
        setPill(S.TEXT_LOAD_FAILED);
        announce(S.LIVE_TEXT_FAILED);
      },
    );
}

function resumeText(): void {
  showLiveVideo();
  candidate = null;
  matchFailed = false;
  renderTextChrome();
  if (ocrState === "idle") ensureOcr();
  if (ocrState !== "ready" || !activePattern) {
    setPill(textIdlePill());
    return;
  }
  setPill(S.TEXT_PILL_READY);
  startLoop();
}

interface Crop {
  x: number;
  y: number;
  width: number;
  height: number;
}

// The guide's screen rectangle in video pixels, undoing object-fit: cover.
function guideCrop(videoWidth: number, videoHeight: number): Crop | null {
  const view = el.video.getBoundingClientRect();
  const guide = el.viewfinder.getBoundingClientRect();
  const scale = Math.max(view.width / videoWidth, view.height / videoHeight);
  if (!scale) return null;
  const left = view.left + (view.width - videoWidth * scale) / 2;
  const top = view.top + (view.height - videoHeight * scale) / 2;
  const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n));
  const x0 = clamp((guide.left - left) / scale, videoWidth);
  const x1 = clamp((guide.right - left) / scale, videoWidth);
  const y0 = clamp((guide.top - top) / scale, videoHeight);
  const y1 = clamp((guide.bottom - top) / scale, videoHeight);
  if (x1 - x0 < 16 || y1 - y0 < 16) return null;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

async function textTick(token: number): Promise<void> {
  const width = el.video.videoWidth;
  const height = el.video.videoHeight;
  const pattern = activePattern;
  const now = performance.now();
  if (!reader.ready || !pattern || ocrBusy || !frameContext || !ocrContext || !width || now - lastDetect < DETECT_INTERVAL_MS) {
    scheduleTick(token);
    return;
  }
  const crop = guideCrop(width, height);
  if (!crop) {
    scheduleTick(token);
    return;
  }

  // Keep the whole frame: it becomes the frozen image if this read matches.
  if (el.frame.width !== width || el.frame.height !== height) {
    el.frame.width = width;
    el.frame.height = height;
  }
  frameContext.drawImage(el.video, 0, 0, width, height);
  const scale = Math.min(OCR_MAX_UPSCALE, OCR_MAX_WIDTH / crop.width);
  const ocrWidth = Math.round(crop.width * scale);
  const ocrHeight = Math.round(crop.height * scale);
  if (ocrCanvas.width !== ocrWidth) ocrCanvas.width = ocrWidth;
  if (ocrCanvas.height !== ocrHeight) ocrCanvas.height = ocrHeight;
  ocrContext.drawImage(el.frame, crop.x, crop.y, crop.width, crop.height, 0, 0, ocrCanvas.width, ocrCanvas.height);
  const image = ocrContext.getImageData(0, 0, ocrWidth, ocrHeight);
  grayscaleContrast(image.data);
  ocrContext.putImageData(image, 0, 0);

  ocrBusy = true;
  let lines: OcrLine[] = [];
  let matches: TextMatch[] = [];
  let reading = true;
  try {
    lines = await reader.read(ocrCanvas);
    reading = false;
    matches = pattern.kind === "custom" ? await matchCustomPattern(pattern.source, lines) : findMatches(pattern, lines);
  } catch (error) {
    if (token !== loopToken || pattern !== activePattern) return;
    const tooSlow = !reading && error instanceof Error && error.message === "Pattern too slow";
    // Only a failed read means the OCR worker is broken; a matching failure
    // leaves it loaded.
    if (reading) {
      await reader.reset();
      ocrState = "failed";
    } else {
      matchFailed = true;
    }
    candidate = null;
    stopLoop();
    renderTextChrome();
    setPill(tooSlow ? S.TEXT_PATTERN_SLOW : S.TEXT_READ_FAILED);
    announce(tooSlow ? S.TEXT_PATTERN_SLOW : S.TEXT_READ_FAILED);
    return;
  } finally {
    ocrBusy = false;
    lastDetect = performance.now();
  }
  const eligible = matches.filter(
    (m) => !ignoredValues.includes(m.value) || performance.now() > ignoreUntil,
  );
  const best = pickNearest(eligible, ocrCanvas.width / 2, ocrCanvas.height / 2);
  const fresh = token === loopToken && pattern === activePattern;
  const confirmation = confirmTextRead(candidate, best?.value ?? null, fresh);
  if (!fresh) return;
  if (!textHintShown) {
    const sawText = lines.some((line) => line.words.some((word) => word.text.trim() !== ""));
    const pill = sawText ? S.TEXT_PILL_READING : S.TEXT_PILL_READY;
    if (el.pill.textContent !== pill) setPill(pill);
  }
  if (best && confirmation.confirmed) {
    void onTextMatch(best, pattern, crop, scale);
    return;
  }
  candidate = confirmation.candidate;
  scheduleTick(token);
}

async function onTextMatch(match: TextMatch, pattern: Pattern, crop: Crop, scale: number): Promise<void> {
  stopLoop();
  candidate = null;
  el.video.pause();
  const x0 = crop.x + match.bbox.x0 / scale - TEXT_OUTLINE_PAD;
  const y0 = crop.y + match.bbox.y0 / scale - TEXT_OUTLINE_PAD;
  const x1 = crop.x + match.bbox.x1 / scale + TEXT_OUTLINE_PAD;
  const y1 = crop.y + match.bbox.y1 / scale + TEXT_OUTLINE_PAD;
  strokeOutline([
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ]);
  el.frame.hidden = false;
  el.video.hidden = true;
  el.viewfinder.classList.add("locked");
  setPill("");
  // The pattern shows in the result sheet instead.
  el.textStatus.hidden = true;
  navigator.vibrate?.(40);
  playBeep();

  const label = patternLabel(pattern);
  current = { value: match.value, format: S.RESULT_TEXT_TAG, pattern: label };
  scans.add(match.value, "text", Date.now(), label);
  updateHistoryEntryPoints();

  const copied = await copyText(match.value);
  showResult(copied);
}

el.modeBarcode.addEventListener("click", () => setMode("barcode"));
el.modeText.addEventListener("click", () => setMode("text"));
el.modeRead.addEventListener("click", () => setMode("read"));

function readPartNumber(): number {
  return addingPart ? readParts.length + 1 : 0;
}

function readIdlePill(): string {
  const part = readPartNumber();
  return part ? S.READ_PILL_PART(part) : S.READ_PILL_READY;
}

function readShutterText(): string {
  const part = readPartNumber();
  return part ? S.READ_SHUTTER_PART(part) : S.READ_SHUTTER;
}

// Camera chrome for Add more: Back to text stands in for the mode switch,
// because switching mode mid-read would orphan the parts.
function renderReadChrome(): void {
  const part = mode === "read" ? readPartNumber() : 0;
  el.modeSwitch.hidden = part > 0;
  el.readBack.hidden = part === 0;
  if (!ocrBusy) el.readShutterLabel.textContent = readShutterText();
  el.readShutter.setAttribute("aria-label", part ? S.READ_SHUTTER_PART(part) : S.READ_SHUTTER_ARIA);
}

function readHintPill(hint: FrameHint): string {
  if (hint === "blur") return S.READ_PILL_STEADY;
  if (hint === "glare") return camera.torchOn ? S.READ_PILL_GLARE_LIGHT : S.READ_PILL_GLARE;
  if (hint === "dark") return camera.torchSupported && !camera.torchOn ? S.READ_PILL_DARK : S.READ_PILL_DARK_NO_LIGHT;
  return readIdlePill();
}

function startReadHints(): void {
  if (readHintTimer) return;
  readHintLast = null;
  readHintTimer = window.setInterval(sampleReadHint, READ_HINT_INTERVAL_MS);
}

function stopReadHints(): void {
  window.clearInterval(readHintTimer);
  readHintTimer = 0;
}

// Judges a small copy of the guide area, without OCR. Hints are advice only:
// the shutter stays enabled whatever they say.
function sampleReadHint(): void {
  const video = el.video;
  if (mode !== "read" || !camera.active || el.camera.hidden || video.hidden || video.paused || video.readyState < 2) {
    if (mode !== "read" || !camera.active) stopReadHints();
    return;
  }
  if (ocrBusy || ocrState !== "ready" || scanPauseTimer || pillTimer || readSheetOpen() || el.history.open || el.patterns.open || !hintContext) return;
  const crop = guideCrop(video.videoWidth, video.videoHeight);
  if (!crop) return;
  const scale = Math.min(1, READ_HINT_WIDTH / Math.max(crop.width, crop.height));
  const width = Math.max(3, Math.round(crop.width * scale));
  const height = Math.max(3, Math.round(crop.height * scale));
  hintCanvas.width = width;
  hintCanvas.height = height;
  hintContext.drawImage(video, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
  const hint = assessFrame(hintContext.getImageData(0, 0, width, height).data, width, height);
  // A hint must hold for two samples before the pill changes, so a single
  // shaky frame does not flicker the text.
  const previous = readHintLast;
  readHintLast = hint;
  if (hint !== previous) return;
  const text = readHintPill(hint);
  if (el.pill.textContent !== text) setPill(text);
  // Spoken at most every 4 s, and only when the text differs from the last
  // one spoken, so screen reader users are not flooded.
  const now = performance.now();
  if (text !== readHintAnnounced && now - readHintAnnouncedAt >= READ_HINT_ANNOUNCE_MS) {
    readHintAnnounced = text;
    readHintAnnouncedAt = now;
    announce(text);
  }
}

function readStage(label: string, percent: number): void {
  el.readStage.textContent = label;
  el.readProgress.value = percent;
  announce(label);
}

function readFailure(reason: string, retry: boolean): void {
  el.readProcessing.close();
  el.readFailureReason.textContent = reason;
  el.readRetry.hidden = !retry;
  el.readFailure.showModal();
  el.readFailureTitle.focus();
}

function appendMarkedText(target: HTMLElement, value: string, words: readonly MarkedWord[]): void {
  let offset = 0;
  for (const word of words) {
    const at = value.indexOf(word.text, offset);
    if (at < 0) continue;
    target.append(document.createTextNode(value.slice(offset, at)));
    if (word.unclear) {
      const marker = document.createElement("span");
      marker.className = "reader-unclear";
      marker.textContent = word.text;
      const label = document.createElement("span");
      label.className = "visually-hidden";
      label.textContent = S.READ_UNCLEAR_SUFFIX;
      marker.append(label);
      target.append(marker);
    } else target.append(document.createTextNode(word.text));
    offset = at + word.text.length;
  }
  target.append(document.createTextNode(value.slice(offset)));
}

function appendSpeechSentences(target: HTMLElement, value: string, words: readonly MarkedWord[]): void {
  let offset = 0;
  for (const sentence of sentenceChunks(value, words)) {
    target.append(document.createTextNode(value.slice(offset, sentence.start)));
    const span = document.createElement("span");
    span.className = "reader-sentence";
    appendMarkedText(span, sentence.text, sentence.words);
    target.append(span);
    speechTargets.push(span);
    offset = sentence.start + sentence.text.length;
  }
  target.append(document.createTextNode(value.slice(offset)));
}

function renderReadDocument(readDoc: ReadDocument): void {
  el.readResultText.replaceChildren();
  speechTargets = [];
  // With parts, each starts with an h2 label and detected headings drop to h3.
  const labelled = readDoc.parts.length > 1;
  for (const part of readDoc.parts) {
    if (labelled) {
      const label = document.createElement("h2");
      label.className = "reader-part";
      label.tabIndex = -1;
      label.textContent = S.READ_PART(part.number);
      el.readResultText.append(label);
    }
    for (const block of part.blocks) {
      if (block.kind === "steps") {
        const list = document.createElement("ol");
        for (const step of block.steps) {
          const item = document.createElement("li");
          item.value = step.number;
          appendSpeechSentences(item, step.text, step.words);
          list.append(item);
        }
        el.readResultText.append(list);
        if (block.checkOrder) {
          const note = document.createElement("p");
          note.className = "reader-order-note";
          note.textContent = S.READ_STEP_ORDER(block.steps.map((step) => step.number).join(", "));
          el.readResultText.append(note);
        }
      } else if (block.kind === "unreadable") {
        const note = document.createElement("p");
        note.className = "reader-unreadable";
        note.textContent = S.READ_UNREADABLE;
        speechTargets.push(note);
        el.readResultText.append(note);
      } else {
        const element = document.createElement(block.kind === "heading" ? labelled ? "h3" : "h2" : "p");
        appendSpeechSentences(element, block.text, block.words);
        el.readResultText.append(element);
      }
    }
  }
}

function showCurrentSpeech(): void {
  const target = speechTargets[currentSpeechIndex];
  if (!target) return;
  userScrolledReader = false;
  el.readShowCurrent.hidden = true;
  target.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
}

function updateSpeech(state: SpeechState, index: number): void {
  speechState = state;
  currentSpeechIndex = index;
  for (const [position, target] of speechTargets.entries()) target.classList.toggle("reader-sentence-current", position === index && state !== "idle" && state !== "error" && state !== "unavailable");
  el.readAloud.textContent = state === "paused" ? S.READ_RESUME : state === "speaking" ? S.READ_PAUSE : S.READ_ALOUD;
  el.readStop.hidden = state !== "speaking" && state !== "paused";
  el.readLarger.hidden = !el.readStop.hidden;
  if (state === "unavailable") el.readSpeechStatus.textContent = S.READ_ALOUD_NONE;
  else if (state === "error") el.readSpeechStatus.textContent = S.READ_ALOUD_ERROR;
  else if (state === "speaking") {
    el.readSpeechStatus.textContent = "";
    const target = speechTargets[index];
    if (target && (!userScrolledReader || target.getBoundingClientRect().bottom < el.readResultScroll.getBoundingClientRect().top || target.getBoundingClientRect().top > el.readResultScroll.getBoundingClientRect().bottom)) showCurrentSpeech();
    else el.readShowCurrent.hidden = false;
  } else if (state === "idle") {
    userScrolledReader = false;
    el.readShowCurrent.hidden = true;
  }
}

if ("speechSynthesis" in window) {
  const engine: SpeechEngine = {
    speak: (utterance) => window.speechSynthesis.speak(utterance as unknown as SpeechSynthesisUtterance),
    cancel: () => window.speechSynthesis.cancel(),
    pause: () => window.speechSynthesis.pause(),
    resume: () => window.speechSynthesis.resume(),
    getVoices: () => window.speechSynthesis.getVoices(),
    onVoicesChanged: typeof window.speechSynthesis.addEventListener === "function"
      ? (listener) => {
        window.speechSynthesis.addEventListener("voiceschanged", listener);
        return () => window.speechSynthesis.removeEventListener("voiceschanged", listener);
      }
      : undefined,
    get paused() { return window.speechSynthesis.paused; },
  };
  speech = new ReadSpeech(engine, updateSpeech);
  el.readAloud.hidden = false;
}
el.readAloud.addEventListener("click", () => {
  if (!speech || !readDocument) return;
  if (speechState === "speaking") speech.pause();
  else if (speechState === "paused") speech.resume();
  else {
    userScrolledReader = false;
    speech.start(speechUnits(readDocument));
  }
});
el.readStop.addEventListener("click", () => {
  speech?.stop();
  el.readSpeechStatus.textContent = S.READ_STOPPED;
  announce(S.READ_STOPPED);
});
el.readShowCurrent.addEventListener("click", showCurrentSpeech);
for (const event of ["wheel", "touchmove", "pointermove"] as const) el.readResultScroll.addEventListener(event, () => { if (speechState === "speaking") userScrolledReader = true; }, { passive: true });

function updateReadSize(): void {
  el.readResult.dataset.size = String(readSize);
  el.readSmaller.disabled = readSize === 1;
  el.readLarger.disabled = readSize === 5;
  el.readSmaller.setAttribute("aria-label", readSize === 1 ? S.READ_SMALLEST : S.READ_SMALLER_ARIA(readSize));
  el.readLarger.setAttribute("aria-label", readSize === 5 ? S.READ_LARGEST : S.READ_LARGER_ARIA(readSize));
}

function changeReadSize(delta: number): void {
  const blocks = [...el.readResultText.children] as HTMLElement[];
  const scrollTop = el.readResultScroll.getBoundingClientRect().top;
  const anchor = blocks.find((block) => block.getBoundingClientRect().top >= scrollTop) ?? blocks.at(-1);
  const before = anchor?.getBoundingClientRect().top ?? scrollTop;
  readSize = Math.max(1, Math.min(5, readSize + delta));
  updateReadSize();
  if (anchor) el.readResultScroll.scrollTop += anchor.getBoundingClientRect().top - before;
  try { localStorage.setItem("read-size-v1", String(readSize)); } catch { /* Size still works. */ }
}

async function processRead(still: HTMLCanvasElement, token: number): Promise<void> {
  readStage(S.READ_STAGE_READING, 35);
  try {
    const blocks = await reader.readPage(still);
    if (token !== readToken || mode !== "read") return;
    const gate = assessRead(blocks);
    if (gate !== "ok") {
      readFailure(gate === "none" ? S.READ_FAIL_NONE : gate === "small" ? S.READ_FAIL_SMALL : S.READ_FAIL_UNCLEAR, false);
      return;
    }
    if (!addingPart) {
      readParts = [];
      readPartLines = [];
    }
    const number = readParts.length + 1;
    readParts = [...readParts, structurePage(blocks, number, readPartLines.at(-1))];
    readPartLines = [...readPartLines, pageLines(blocks)];
    addingPart = false;
    renderReadChrome();
    readStage(S.READ_STAGE_PERCENT(100), 100);
    el.readProcessing.close();
    openReader();
    if (number > 1) {
      const label = [...el.readResultText.querySelectorAll<HTMLElement>(".reader-part")].at(-1);
      label?.scrollIntoView({ block: "start" });
      label?.focus();
      announce(S.READ_PART_ADDED(number));
    }
  } catch {
    if (token === readToken && mode === "read") readFailure(S.READ_FAIL_ERROR, true);
  } finally {
    if (token === readToken) {
      ocrBusy = false;
      el.readShutter.disabled = false;
    }
  }
}

// Shows readParts in the reader with the camera stopped behind it.
function openReader(): void {
  readOpened = null;
  stopReadHints();
  camera.stop();
  el.camera.hidden = true;
  showReader(buildReadDocument(readParts));
}

function showReader(readDoc: ReadDocument): void {
  readDocument = readDoc;
  renderReadDocument(readDoc);
  el.readResultTitle.textContent = readOpened ? readOpened.title : S.READ_RESULT_TITLE;
  el.readSpeechStatus.textContent = "";
  updateReadSize();
  el.readCopyStatus.textContent = readOpened?.truncated ? S.READ_TRUNCATED : "";
  el.readCopyFallback.hidden = true;
  el.readConfirm.hidden = true;
  el.readActions.hidden = false;
  el.readRetakePart.textContent = readParts.length > 1 ? S.READ_RETAKE_PART(readParts.length) : S.READ_RETAKE;
  renderSaveState();
  el.readResult.showModal();
  el.readResultTitle.focus();
}

function renderSaveState(): void {
  const saved = !readOpened && readSavedParts === readParts;
  el.readSave.hidden = readOpened !== null;
  el.readSave.disabled = saved;
  el.readSave.textContent = saved ? S.READ_SAVED : S.READ_SAVE;
  el.readDelete.hidden = readOpened === null;
  // A saved read has no photo or camera context to add to.
  el.readEndActions.hidden = readOpened !== null;
}

// Saves the capture shown in the reader. Reports failure honestly and returns
// whether the read is now in History.
function saveRead(): boolean {
  if (!readDocument || readOpened) return false;
  const result = reads.save(readDocument);
  if (!result.ok) {
    el.readCopyStatus.textContent = S.READ_SAVE_FAILED;
    announce(S.READ_SAVE_FAILED);
    return false;
  }
  readSavedParts = readParts;
  renderSaveState();
  updateHistoryEntryPoints();
  const status = result.entry?.truncated ? `${S.READ_SAVED_STATUS}. ${S.READ_TRUNCATED}` : S.READ_SAVED_STATUS;
  el.readCopyStatus.textContent = status;
  announce(status);
  return true;
}

// Opens a saved read over the History panel; Done returns to History.
function openSavedRead(entry: SavedRead): void {
  readOpened = entry;
  showReader(entry.document);
}

function closeSavedRead(deleted = false): void {
  const id = readOpened?.id;
  if (speechState === "speaking" || speechState === "paused") announce(S.READ_STOPPED);
  speech?.stop();
  readOpened = null;
  readDocument = null;
  el.readResult.close();
  renderHistory();
  updateHistoryEntryPoints();
  const row = id && !deleted ? el.historyList.querySelector<HTMLElement>(`[data-read-id="${CSS.escape(id)}"]`) : null;
  (row ?? el.historyTitle).focus();
  if (deleted) announce(S.READ_DELETED);
}

function showReadConfirm(kind: "close" | "delete"): void {
  readConfirmKind = kind;
  const question = kind === "close" ? S.READ_CONFIRM_CLOSE : S.READ_CONFIRM_DELETE;
  el.readConfirmText.textContent = question;
  el.readSaveClose.hidden = kind !== "close";
  el.readKeep.textContent = kind === "close" ? S.READ_KEEP_READING : S.BTN_CANCEL;
  el.readDiscard.textContent = kind === "close" ? S.READ_DISCARD : S.READ_DELETE;
  el.readActions.hidden = true;
  el.readConfirm.hidden = false;
  el.readKeep.focus();
  announce(question);
}

function discardRead(): void {
  readParts = [];
  readPartLines = [];
  readSavedParts = null;
  addingPart = false;
  readerToCamera();
}

// Leaves the reader for the camera. Speech stops first, then the camera
// restarts with focus on the shutter.
function readerToCamera(): void {
  if (speechState === "speaking" || speechState === "paused") announce(S.READ_STOPPED);
  speech?.stop();
  readStill = null;
  readDocument = null;
  el.readResult.close();
  renderReadChrome();
  showLiveVideo();
  void startCamera().then(() => {
    if (mode === "read" && !el.camera.hidden && !el.readShutter.hidden) el.readShutter.focus();
  });
}

async function takeReadPhoto(): Promise<void> {
  if (mode !== "read" || !camera.active || ocrBusy) return;
  const token = ++readToken;
  ocrBusy = true;
  el.readShutter.disabled = true;
  el.readShutterLabel.textContent = S.READ_SHUTTER_BUSY;
  readStage(S.READ_STAGE_PREPARING, 10);
  el.readProcessing.showModal();
  el.readStage.focus();
  try {
    if (!reader.ready) await reader.load(() => undefined);
    if (token !== readToken) return;
    const photo = await camera.capturePhoto();
    if (token !== readToken) return;
    let dimensions: { width: number; height: number };
    if (photo instanceof Blob) {
      if (typeof createImageBitmap === "function") {
        const image = await createImageBitmap(photo);
        dimensions = { width: image.width, height: image.height };
        image.close();
      } else {
        const url = URL.createObjectURL(photo);
        try {
          const image = new Image();
          image.src = url;
          await image.decode();
          dimensions = { width: image.naturalWidth, height: image.naturalHeight };
        } finally { URL.revokeObjectURL(url); }
      }
    } else dimensions = photo;
    if (token !== readToken) return;
    const crop = readGuideCrop(el.viewfinder.getBoundingClientRect(), el.video.getBoundingClientRect(), dimensions,
      { width: el.video.videoWidth, height: el.video.videoHeight });
    if (!crop) throw new Error("Read guide is outside the camera image");
    if (frameContext && el.video.videoWidth && el.video.videoHeight) {
      el.frame.width = el.video.videoWidth;
      el.frame.height = el.video.videoHeight;
      frameContext.drawImage(el.video, 0, 0, el.frame.width, el.frame.height);
      el.video.pause();
      el.video.hidden = true;
      el.frame.hidden = false;
      el.viewfinder.classList.add("locked");
      setPill("");
    }
    const still = await cropReadStill(photo, crop);
    if (token !== readToken) return;
    readStill = still;
    await processRead(still, token);
  } catch {
    if (token === readToken) readFailure(S.READ_FAIL_ERROR, false);
  } finally {
    if (token === readToken) {
      ocrBusy = false;
      el.readShutter.disabled = false;
      el.readShutterLabel.textContent = readShutterText();
    }
  }
}

el.readShutter.addEventListener("click", () => void takeReadPhoto());
el.readCancel.addEventListener("click", () => {
  readToken++;
  readStill = null;
  ocrBusy = false;
  el.readShutter.disabled = false;
  el.readProcessing.close();
  el.readShutterLabel.textContent = readShutterText();
  returnToLiveCamera();
  el.readShutter.focus();
});
el.readProcessing.addEventListener("cancel", (event) => { event.preventDefault(); el.readCancel.click(); });
el.readRetry.addEventListener("click", () => {
  if (!readStill || ocrBusy) return;
  el.readFailure.close();
  el.readProcessing.showModal();
  el.readStage.focus();
  ocrBusy = true;
  void processRead(readStill, ++readToken);
});
el.readRetake.addEventListener("click", () => {
  readStill = null;
  el.readFailure.close();
  returnToLiveCamera();
  el.readShutter.focus();
});
// Escape or a back gesture closes the sheet natively; treat it as Retake so
// the frozen frame and the old still are dropped.
el.readFailure.addEventListener("cancel", (event) => { event.preventDefault(); el.readRetake.click(); });
el.readDone.addEventListener("click", () => {
  if (readOpened) closeSavedRead();
  else if (readParts.length >= 2 && readSavedParts !== readParts) showReadConfirm("close");
  else discardRead();
});
el.readSave.addEventListener("click", () => {
  if (saveRead()) el.readDone.focus();
});
el.readDelete.addEventListener("click", () => showReadConfirm("delete"));
el.readSaveClose.addEventListener("click", () => {
  if (saveRead()) discardRead();
  else {
    el.readConfirmText.textContent = S.READ_SAVE_FAILED;
    el.readKeep.focus();
  }
});
el.readDiscard.addEventListener("click", () => {
  if (readConfirmKind === "close") {
    discardRead();
    return;
  }
  if (readOpened && reads.delete(readOpened.id)) closeSavedRead(true);
  else {
    el.readConfirmText.textContent = S.READ_DELETE_FAILED;
    announce(S.READ_DELETE_FAILED);
    el.readKeep.focus();
  }
});
el.readKeep.addEventListener("click", () => {
  el.readConfirm.hidden = true;
  el.readActions.hidden = false;
  (readConfirmKind === "delete" ? el.readDelete : el.readDone).focus();
});
el.readAddMore.addEventListener("click", () => {
  addingPart = true;
  readerToCamera();
});
el.readRetakePart.addEventListener("click", () => {
  readParts = readParts.slice(0, -1);
  readPartLines = readPartLines.slice(0, -1);
  addingPart = readParts.length > 0;
  readerToCamera();
});
el.readBack.addEventListener("click", () => {
  if (ocrBusy || !readParts.length) return;
  addingPart = false;
  renderReadChrome();
  openReader();
});
el.readSmaller.addEventListener("click", () => changeReadSize(-1));
el.readLarger.addEventListener("click", () => changeReadSize(1));
el.readCopy.addEventListener("click", async () => {
  if (!readDocument) return;
  const text = readText(readDocument);
  const copied = await copyText(text);
  el.readCopyStatus.textContent = copied ? S.STATUS_COPIED : S.READ_COPY_FAILED;
  if (copied) el.readCopyFallback.hidden = true;
  else {
    el.readCopyFallback.value = text;
    el.readCopyFallback.hidden = false;
    selectForManualCopy(el.readCopyFallback);
  }
});
// Escape never discards: with the confirmation showing it keeps reading.
el.readResult.addEventListener("cancel", (event) => {
  event.preventDefault();
  (el.readConfirm.hidden ? el.readDone : el.readKeep).click();
});
el.readResult.addEventListener("close", () => speech?.stop());
el.ctrlPattern.addEventListener("click", () => openPatterns(el.ctrlPattern));
el.btnOcrRetry.addEventListener("click", () => {
  if (ocrState === "failed") ensureOcr();
  else resumeScanning(true);
  (mode === "read" ? el.readShutter : el.ctrlPattern).focus();
});

// ---------------------------------------------------------------------------
// Pattern panel

function openPatterns(opener: HTMLElement): void {
  stopLoop();
  patternsOpener = opener;
  patternsCloseMessage = "";
  history.pushState({ panel: "patterns" }, "");
  el.patterns.showModal();
  setPill("");
  renderTextChrome();
  showPatternList();
}

// The first useful control: the active recent pattern, else the first one,
// else the first form choice.
function focusPatternList(): void {
  const first =
    el.recentList.querySelector<HTMLElement>(".recent-use[aria-current='true']") ??
    el.recentList.querySelector<HTMLElement>(".recent-use") ??
    el.chooseCode;
  first.focus();
}

function showPatternList(options: { focus?: boolean } = {}): void {
  editing = null;
  el.patternForm.hidden = true;
  el.patternsList.hidden = false;
  el.btnPatternUse.hidden = true;
  renderRecent();
  el.patterns.querySelector(".pattern-scroll")?.scrollTo(0, 0);
  if (options.focus !== false) focusPatternList();
}

function renderRecent(): void {
  el.patternsOff.hidden = patternStore.available;
  const recent = patternStore.recent;
  el.recentSection.hidden = !patternStore.available && recent.length === 0;
  el.recentEmpty.hidden = recent.length > 0;
  el.recentList.hidden = recent.length === 0;
  const activeKey = activePattern ? patternKey(activePattern) : null;
  const rows = recent.map((pattern, index) => {
    const label = patternLabel(pattern);
    const item = document.createElement("li");
    item.className = "recent-row";
    const active = patternKey(pattern) === activeKey;
    if (active) item.classList.add("is-active");
    const use = document.createElement("button");
    use.type = "button";
    use.className = "recent-use";
    const name = document.createElement("span");
    name.textContent = label;
    use.append(name);
    use.setAttribute("aria-label", active ? S.PATTERN_RECENT_ACTIVE_ARIA(label) : S.PATTERN_RECENT_ARIA(label));
    if (active) {
      use.setAttribute("aria-current", "true");
      const tag = document.createElement("span");
      tag.className = "format-tag active-tag";
      tag.textContent = S.PATTERN_ACTIVE;
      tag.setAttribute("aria-hidden", "true");
      use.append(tag);
    }
    use.addEventListener("click", () => choosePattern(pattern));
    const actions = document.createElement("div");
    actions.className = "recent-actions";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "btn btn-secondary";
    edit.textContent = S.PATTERN_EDIT;
    edit.setAttribute("aria-label", S.PATTERN_EDIT_ARIA(label));
    edit.addEventListener("click", () => showForm(pattern.kind, pattern));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn btn-secondary btn-danger";
    remove.textContent = S.PATTERN_REMOVE;
    remove.setAttribute("aria-label", S.PATTERN_REMOVE_ARIA(label));
    const confirm = document.createElement("div");
    confirm.className = "recent-confirm";
    confirm.hidden = true;
    const question = document.createElement("p");
    question.className = "confirm-text";
    question.id = `remove-question-${index}`;
    question.textContent = S.PATTERN_REMOVE_CONFIRM(label);
    confirm.setAttribute("role", "group");
    confirm.setAttribute("aria-labelledby", question.id);
    const confirmActions = document.createElement("div");
    confirmActions.className = "action-row";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "btn btn-secondary";
    cancel.textContent = S.PATTERN_REMOVE_CANCEL;
    const removeOk = document.createElement("button");
    removeOk.type = "button";
    removeOk.className = "btn btn-danger-fill";
    removeOk.textContent = S.PATTERN_REMOVE_OK;
    const restore = () => {
      confirm.hidden = true;
      use.hidden = false;
      actions.hidden = false;
      item.classList.remove("is-confirming");
      remove.focus();
    };
    cancel.addEventListener("click", restore);
    remove.addEventListener("click", () => {
      item.classList.add("is-confirming");
      use.hidden = true;
      actions.hidden = true;
      confirm.hidden = false;
      cancel.focus();
      announce(S.PATTERN_REMOVE_CONFIRM(label));
    });
    removeOk.addEventListener("click", () => {
      patternStore.remove(pattern);
      const wasActive = activePattern !== null && patternKey(activePattern) === patternKey(pattern);
      if (wasActive) activePattern = null;
      renderTextChrome();
      renderRecent();
      focusPatternList();
      announce(wasActive ? S.LIVE_PATTERN_REMOVED(label) : S.LIVE_PATTERN_REMOVED_OTHER(label));
    });
    confirmActions.append(cancel, removeOk);
    confirm.append(question, confirmActions);
    actions.append(edit, remove);
    item.append(use, actions, confirm);
    return item;
  });
  el.recentList.replaceChildren(...rows);
}

const formTitles: Record<FormKind, string> = {
  code: S.PATTERN_CODE,
  digits: S.PATTERN_DIGITS,
  custom: S.PATTERN_CUSTOM,
};

function showForm(kind: FormKind, prefill: Pattern | null = null): void {
  formKind = kind;
  editing = prefill;
  clearFieldErrors();
  el.formTitle.textContent = formTitles[kind];
  el.fieldPrefix.hidden = kind !== "code";
  el.fieldContains.hidden = kind !== "code";
  el.fieldSuffix.hidden = kind !== "code";
  el.fieldLength.hidden = kind !== "code";
  el.fieldChars.hidden = kind !== "code";
  el.fieldDigits.hidden = kind !== "digits";
  el.fieldRegex.hidden = kind !== "custom";
  el.inputPrefix.value = prefill?.kind === "code" ? prefill.prefix ?? "" : "";
  el.inputContains.value = prefill?.kind === "code" ? prefill.contains ?? "" : "";
  el.inputSuffix.value = prefill?.kind === "code" ? prefill.suffix ?? "" : "";
  el.inputLength.value = prefill?.kind === "code" && prefill.length ? String(prefill.length) : "";
  el.charsLetters.checked = prefill?.kind === "code" && prefill.letters;
  el.charsNumbers.checked = prefill?.kind === "code" && prefill.numbers;
  el.charsSymbols.checked = prefill?.kind === "code" && prefill.symbols;
  updateCharacterSummary();
  el.inputDigits.value = prefill?.kind === "digits" ? String(prefill.count) : "";
  el.inputRegex.value = prefill?.kind === "custom" ? prefill.source : "";
  el.patternsList.hidden = true;
  el.patternForm.hidden = false;
  el.btnPatternUse.hidden = false;
  el.patterns.querySelector(".pattern-scroll")?.scrollTo(0, 0);
  const first = { code: el.inputPrefix, digits: el.inputDigits, custom: el.inputRegex }[kind];
  first.focus();
}

const fieldErrors: [HTMLInputElement, string][] = [
  [el.inputPrefix, "error-prefix"],
  [el.inputContains, "error-contains"],
  [el.inputSuffix, "error-suffix"],
  [el.inputLength, "error-length"],
  [el.inputDigits, "error-digits"],
  [el.inputRegex, "error-regex"],
];

function clearFieldErrors(): void {
  for (const [input, errorId] of fieldErrors) {
    input.removeAttribute("aria-invalid");
    const error = $(errorId);
    error.hidden = true;
    error.textContent = "";
  }
}

function errorTarget(error: PatternError): [HTMLInputElement, string] {
  switch (error) {
    case "prefix":
      return [el.inputPrefix, S.PATTERN_ERROR_PREFIX];
    case "contains":
      return [el.inputContains, S.PATTERN_ERROR_CONTAINS];
    case "suffix":
      return [el.inputSuffix, S.PATTERN_ERROR_SUFFIX];
    case "rule":
      return [el.inputPrefix, S.PATTERN_ERROR_RULE];
    case "length":
      return [el.inputLength, S.PATTERN_ERROR_LENGTH];
    case "range":
      return [formKind === "digits" ? el.inputDigits : el.inputLength, S.PATTERN_ERROR_RANGE(LENGTH_MIN, LENGTH_MAX)];
    case "digits":
      return [el.inputDigits, S.PATTERN_ERROR_DIGITS];
    case "regex-empty":
      return [el.inputRegex, S.PATTERN_ERROR_REGEX_EMPTY];
    case "regex-invalid":
      return [el.inputRegex, S.PATTERN_ERROR_REGEX_INVALID];
    case "regex-broad":
      return [el.inputRegex, S.PATTERN_ERROR_REGEX_BROAD];
  }
}

function formInput(): PatternInput {
  if (formKind === "code") return { kind: "code", prefix: el.inputPrefix.value, contains: el.inputContains.value, suffix: el.inputSuffix.value, length: el.inputLength.value, letters: el.charsLetters.checked, numbers: el.charsNumbers.checked, symbols: el.charsSymbols.checked };
  if (formKind === "digits") return { kind: "digits", count: el.inputDigits.value };
  return { kind: "custom", source: el.inputRegex.value };
}

function updateCharacterSummary(): void {
  el.charsSummary.textContent = characterSummary({ letters: el.charsLetters.checked, numbers: el.charsNumbers.checked, symbols: el.charsSymbols.checked });
}

for (const input of [el.charsLetters, el.charsNumbers, el.charsSymbols]) {
  input.addEventListener("change", updateCharacterSummary);
}

el.patternForm.addEventListener("submit", (event) => {
  event.preventDefault();
  clearFieldErrors();
  const result = buildPattern(formInput());
  if (!result.ok) {
    // The error is tied to the field, so focusing the field reads it out.
    const [input, message] = errorTarget(result.error);
    const errorEl = fieldErrors.find(([field]) => field === input)?.[1];
    if (errorEl) {
      const node = $(errorEl);
      node.textContent = message;
      node.hidden = false;
    }
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }
  if (editing && patternKey(editing) !== patternKey(result.pattern)) patternStore.remove(editing);
  choosePattern(result.pattern);
});

function choosePattern(pattern: Pattern): void {
  activePattern = pattern;
  patternStore.use(pattern);
  candidate = null;
  renderTextChrome();
  patternsCloseMessage =
    ocrState === "ready" || mode !== "text" ? S.LIVE_PATTERN_ACTIVE(patternTarget(pattern)) : "";
  requestClosePatterns();
}

el.chooseCode.addEventListener("click", () => showForm("code"));
el.chooseDigits.addEventListener("click", () => showForm("digits"));
el.chooseCustom.addEventListener("click", () => showForm("custom"));

el.btnPatternsCancel.addEventListener("click", () => {
  // In a form, Cancel goes back to the list; in the list it closes.
  if (!el.patternForm.hidden) showPatternList();
  else requestClosePatterns();
});

el.patterns.addEventListener("cancel", (event) => {
  event.preventDefault();
  const confirm = el.recentList.querySelector<HTMLElement>(".is-confirming");
  if (confirm) {
    confirm.querySelector<HTMLButtonElement>(".recent-confirm .btn-secondary")?.click();
    return;
  }
  requestClosePatterns();
});

function requestClosePatterns(): void {
  if ((history.state as { panel?: string } | null)?.panel === "patterns") history.back();
  else void finishClosePatterns();
}

async function finishClosePatterns(): Promise<void> {
  await closeDialog(el.patterns);
  renderTextChrome();
  const opener = patternsOpener.hidden || patternsOpener.offsetParent === null ? el.modeText : patternsOpener;
  opener.focus();
  if (patternsCloseMessage) announce(patternsCloseMessage);
  patternsCloseMessage = "";
  resumeScanning(true);
}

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
  el.btnCopy.textContent = S.BTN_COPY;
  el.btnScanAgain.textContent = S.BTN_SCAN_AGAIN;
  el.btnChooserAgain.textContent = S.BTN_SCAN_AGAIN;
  el.chooserBody.textContent = S.CHOOSER_BODY;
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

  el.modeBarcode.textContent = S.MODE_BARCODE;
  el.modeBarcode.setAttribute("aria-label", S.MODE_BARCODE_ARIA);
  el.modeText.textContent = S.MODE_TEXT;
  el.modeText.setAttribute("aria-label", S.MODE_TEXT_ARIA);
  el.modeRead.textContent = S.MODE_READ;
  el.modeRead.setAttribute("aria-label", S.MODE_READ_ARIA);
  el.readShutterLabel.textContent = S.READ_SHUTTER;
  el.readShutter.setAttribute("aria-label", S.READ_SHUTTER_ARIA);
  el.readBack.textContent = S.READ_BACK_TO_TEXT;
  el.readAddMore.textContent = S.READ_ADD_MORE;
  el.readKeep.textContent = S.READ_KEEP_READING;
  el.readDiscard.textContent = S.READ_DISCARD;
  el.readSave.textContent = S.READ_SAVE;
  el.readDelete.textContent = S.READ_DELETE;
  el.readSaveClose.textContent = S.READ_SAVE_CLOSE;
  el.readRowHint.textContent = S.HISTORY_READ_HINT;
  el.readNote.textContent = S.READ_STAGE_NOTE;
  el.readCancel.textContent = S.READ_CANCEL;
  el.readFailureTitle.textContent = S.READ_FAIL_TITLE;
  el.readRetry.textContent = S.TEXT_RETRY;
  el.readRetake.textContent = S.READ_FAIL_RETAKE;
  el.readTipsTitle.textContent = S.READ_TIPS;
  el.readTipsText.textContent = S.READ_TIPS_TEXT;
  el.readResultTitle.textContent = S.READ_RESULT_TITLE;
  el.readSafety.textContent = S.READ_SAFETY;
  el.readSmaller.textContent = S.READ_SMALLER;
  el.readLarger.textContent = S.READ_LARGER;
  el.readCopy.textContent = S.READ_COPY;
  el.readCopyFallback.setAttribute("aria-label", S.READ_COPY_FALLBACK);
  el.readDone.textContent = S.READ_DONE;
  el.readAloud.textContent = S.READ_ALOUD;
  el.readAloud.setAttribute("aria-description", S.READ_ALOUD_DESC);
  el.readStop.textContent = S.READ_STOP;
  el.readShowCurrent.textContent = S.READ_SHOW_CURRENT;
  el.btnOcrRetry.textContent = S.TEXT_RETRY;
  el.patternsTitle.textContent = S.PATTERN_TITLE;
  el.patternsOff.textContent = S.PATTERN_STORAGE_OFF;
  el.recentTitle.textContent = S.PATTERN_RECENT;
  el.recentEmpty.textContent = S.PATTERN_RECENT_EMPTY;
  $("choose-code-label").textContent = S.PATTERN_CODE;
  $("choose-code-hint").textContent = S.PATTERN_CODE_HINT;
  el.chooseDigits.textContent = S.PATTERN_DIGITS;
  el.advancedSummary.textContent = S.PATTERN_ADVANCED;
  el.chooseCustom.textContent = S.PATTERN_CUSTOM;
  const labels: [HTMLInputElement, string][] = [
    [el.inputPrefix, S.PATTERN_PREFIX],
    [el.inputContains, S.PATTERN_CONTAINS],
    [el.inputSuffix, S.PATTERN_SUFFIX],
    [el.inputLength, S.PATTERN_TOTAL_LENGTH],
    [el.inputDigits, S.PATTERN_DIGIT_COUNT],
    [el.inputRegex, S.PATTERN_REGEX],
  ];
  for (const [input, text] of labels) {
    const label = input.labels?.[0];
    if (label) label.textContent = text;
  }
  $("help-prefix").textContent = S.PATTERN_PREFIX_HELP;
  $("help-contains").textContent = S.PATTERN_CONTAINS_HELP;
  $("help-suffix").textContent = S.PATTERN_SUFFIX_HELP;
  $("help-length").textContent = S.PATTERN_TOTAL_LENGTH_HELP;
  $("chars-legend").textContent = S.PATTERN_CHARACTERS;
  $("chars-letters-label").textContent = S.PATTERN_CHARS_LETTERS;
  $("chars-numbers-label").textContent = S.PATTERN_CHARS_NUMBERS;
  $("chars-symbols-label").textContent = S.PATTERN_CHARS_SYMBOLS;
  $("help-chars").textContent = S.PATTERN_CHARS_HELP;
  $("help-regex").textContent = S.PATTERN_REGEX_HELP;
  el.btnPatternsCancel.textContent = S.PATTERN_CANCEL;
  el.btnPatternUse.textContent = S.PATTERN_USE;
  renderMode();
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
