import { APP_NAME } from "./app-name.ts";

// Interface strings, verbatim from docs/product-interface/01-uiuxdesigner.md.

export const DOC_TITLE = `${APP_NAME}: scan a barcode, copy the text`;
export const META_DESC =
  "Scan a barcode with your phone camera and copy its text. Works offline in your browser. Nothing leaves your device.";

const FORMAT_NAMES: Record<string, string> = {
  ean_13: "EAN-13",
  ean_8: "EAN-8",
  upc_a: "UPC-A",
  upc_e: "UPC-E",
  code_128: "Code 128",
  code_39: "Code 39",
  code_93: "Code 93",
  itf: "ITF",
  codabar: "Codabar",
  qr_code: "QR code",
  data_matrix: "Data Matrix",
  pdf417: "PDF417",
  aztec: "Aztec",
};

export function formatName(format: string): string {
  return FORMAT_NAMES[format] ?? "Barcode";
}

export const S = {
  H1_SCANNER: "Scanner",

  START_TITLE: "Scan a barcode. Copy its text.",
  START_BODY: "Product codes, QR codes, and 11 more formats.",
  START_PRIVACY: "The camera image stays on this device.",
  START_BTN: "Start camera",
  START_BTN_BUSY: "Starting camera",
  HISTORY_LINK: "History",
  LIVE_CAMERA_ON: "Camera on. Point at a barcode.",

  PILL_SCANNING: "Point at a barcode",
  PILL_LOADING: "Loading scanner",
  PILL_HINT: "Hold steady, a hand's width away",
  PILL_HINT_LIGHT: "Hold steady. Try the light if it's dark.",
  PILL_LIGHT_FAIL: "Light not available",
  CTRL_LIGHT: "Light",
  CTRL_LIGHT_ON: "Light on",
  CTRL_HISTORY: "History",
  CTRL_HISTORY_ARIA: (count: number) => `History, ${count} scans`,
  CTRL_SWITCH: "Switch",
  CTRL_SWITCH_ARIA: "Switch camera",
  LIVE_SWITCHED: (n: number, total: number) => `Camera ${n} of ${total}.`,

  RESULT_HEADING_SR: "Scanned",
  STATUS_COPIED: "Copied to clipboard",
  STATUS_NOT_COPIED: "Not copied yet. Tap Copy.",
  STATUS_COPY_FAILED: "Couldn't copy. Select the text and copy it.",
  BTN_COPY: "Copy",
  BTN_COPY_ARIA: (format: string) => `Copy ${format} value`,
  BTN_SCAN_AGAIN: "Scan again",
  LIVE_RESULT_COPIED: (format: string, value: string) =>
    `${format} scanned: ${value}. Copied to clipboard.`,
  LIVE_RESULT_NOT_COPIED: (format: string, value: string) =>
    `${format} scanned: ${value}. Not copied. Use the Copy button.`,
  LIVE_RESULT_LONG_COPIED: (format: string, length: number) =>
    `${format} scanned, ${length} characters. Copied to clipboard.`,
  LIVE_RESULT_LONG_NOT_COPIED: (format: string, length: number) =>
    `${format} scanned, ${length} characters. Not copied. Use the Copy button.`,
  LIVE_COPY_OK: "Copied to clipboard.",
  LIVE_COPY_FAIL: "Couldn't copy. Select the text and copy it.",

  HISTORY_TITLE: "History",
  HISTORY_COUNT: (count: number) =>
    count === 1 ? "1 scan on this device" : `${count} scans on this device`,
  HISTORY_ROW_META: (format: string, time: string) => `${format}, ${time}`,
  HISTORY_ROW_HINT: "Tap to copy",
  HISTORY_ROW_COPIED: "Copied",
  HISTORY_ROW_FAILED: "Couldn't copy",
  // Not in the 01 strings table (added in fix round 1, audit A03); needs
  // designer sign-off.
  HISTORY_ROW_FALLBACK_LABEL: "Value to copy",
  TIME_TODAY: (time: string) => `Today ${time}`,
  TIME_YESTERDAY: (time: string) => `Yesterday ${time}`,
  BTN_CLEAR_ALL: "Clear all",
  BTN_BACK_TO_SCAN: "Back to scanning",
  BTN_BACK_TO_SCAN_FROM_MSG: "Close",
  CONFIRM_CLEAR: (count: number) =>
    count === 1
      ? "Clear 1 scan? This can't be undone."
      : `Clear all ${count} scans? This can't be undone.`,
  BTN_CANCEL: "Cancel",
  BTN_CLEAR: "Clear",
  HISTORY_EMPTY_TITLE: "No scans yet.",
  HISTORY_EMPTY_BODY: "Your scans show up here, newest first. They stay on this device.",
  HISTORY_OFF_TITLE: "History is off.",
  HISTORY_OFF_BODY:
    "This browser is blocking storage, so scans can't be saved. Scanning and copying still work.",
  LIVE_ROW_COPIED: "Copied to clipboard.",
  LIVE_ROW_FAILED: "Couldn't copy.",
  LIVE_CLEARED: "History cleared.",
  // Not in the 01 strings table (added in fix round 1, review F4); needs
  // designer sign-off.
  CLEAR_FAILED: "Couldn't clear history. Try again.",

  BTN_TRY_AGAIN: "Try again",
  BTN_RELOAD: "Reload",
  BTN_RESUME: "Resume camera",
  LIVE_PAUSED: "Camera paused.",
} as const;

export type MessageKind =
  | "start"
  | "denied"
  | "no-camera"
  | "insecure"
  | "unsupported"
  | "busy"
  | "failed"
  | "no-scanner"
  | "paused";

export type MessageAction = "start" | "retry" | "reload" | "resume" | null;

export interface MessageCopy {
  title: string;
  body: string;
  ios?: string;
  android?: string;
  small?: string;
  action: MessageAction;
  actionLabel?: string;
}

export const MESSAGES: Record<MessageKind, MessageCopy> = {
  start: {
    title: S.START_TITLE,
    body: S.START_BODY,
    small: S.START_PRIVACY,
    action: "start",
    actionLabel: S.START_BTN,
  },
  denied: {
    title: "Camera access is off",
    body: `${APP_NAME} needs the camera to scan. Allow camera access for this site in your browser settings, then tap Try again.`,
    ios: "On iPhone or iPad: in Safari, open the page menu in the address bar, tap Website Settings, and set Camera to Allow.",
    android: "On Android: in Chrome, tap the icon left of the address, tap Permissions, and turn on Camera.",
    small: "If that doesn't work, check that the browser is allowed to use the camera in your device settings.",
    action: "retry",
    actionLabel: S.BTN_TRY_AGAIN,
  },
  "no-camera": {
    title: "No camera found",
    body: `This device has no camera ${APP_NAME} can use. Connect one, or open this page on your phone.`,
    action: "retry",
    actionLabel: S.BTN_TRY_AGAIN,
  },
  insecure: {
    title: "This page needs a secure connection",
    body: "Browsers only allow the camera on secure pages. Open this page with an address that starts with https://.",
    action: null,
  },
  unsupported: {
    title: "This browser can't use the camera",
    body: "Open this page in Safari on iPhone or iPad, or Chrome on Android.",
    action: null,
  },
  busy: {
    title: "Camera is busy",
    body: "Another app or tab may be using the camera. Close it, then tap Try again.",
    action: "retry",
    actionLabel: S.BTN_TRY_AGAIN,
  },
  failed: {
    title: "Camera didn't start",
    body: "Tap Try again. If it keeps failing, reload the page.",
    action: "retry",
    actionLabel: S.BTN_TRY_AGAIN,
  },
  "no-scanner": {
    title: "Scanner didn't load",
    body: "Check your connection, then reload the page.",
    action: "reload",
    actionLabel: S.BTN_RELOAD,
  },
  paused: {
    title: "Camera paused",
    body: "The camera stops when you leave the page.",
    action: "resume",
    actionLabel: S.BTN_RESUME,
  },
};
