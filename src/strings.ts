import { APP_NAME } from "./app-name.ts";

// Interface strings.

export const DOC_TITLE = `${APP_NAME}: scan a barcode or text, copy it`;
export const META_DESC =
  "Scan barcodes, QR codes, or printed text with your camera. Copy the result. Runs on your device.";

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
  text: "Text",
};

export function formatName(format: string): string {
  return FORMAT_NAMES[format] ?? "Barcode";
}

export const S = {
  H1_SCANNER: "Scanner",

  START_TITLE: "Scan a barcode or text. Copy it.",
  START_BODY: "Barcodes, QR codes, or a code in printed text.",
  START_PRIVACY: "The camera image stays on this device.",
  START_BTN: "Start camera",
  START_BTN_BUSY: "Starting camera",
  HISTORY_LINK: "History",
  LIVE_CAMERA_ON: "Camera on. Point at a barcode.",

  PILL_GET_READY: "Get ready",
  PILL_SCANNING: "Point at a barcode",
  PILL_AREA: "Line up one code in the frame",
  PILL_LOADING: "Loading scanner",
  PILL_HINT: "Hold steady, a hand's width away",
  PILL_HINT_LIGHT: "Hold steady. Try the light if it's dark.",
  PILL_LIGHT_FAIL: "Light not available",
  CTRL_LIGHT: "Light",
  CTRL_HISTORY: "History",
  CTRL_AREA_LABEL: (size: string) => `Area ${size}`,
  CTRL_AREA_ARIA: (size: string, name: string) => `Area ${size}, ${name}`,
  AREA_NAMES: {
    "1/1": "full height",
    "2/3": "two-thirds height",
    "1/2": "half height",
    "1/4": "quarter height",
  },
  CTRL_ZOOM_LABEL: (level: string) => `${level}x`,
  CTRL_ZOOM_ARIA: (level: string) => `${level}x, reset zoom`,
  CTRL_HISTORY_ARIA: (count: number, reads = 0) =>
    `History, ${count} ${count === 1 ? "scan" : "scans"}${reads ? `, ${reads} ${reads === 1 ? "saved read" : "saved reads"}` : ""}`,

  // Barcode type lock and code chooser, from
  // docs/product-interface/22-code-choice-design.md.
  TYPE_CTRL: (label: string) => `Type: ${label}`,
  TYPE_LABELS: { all: "All", linear: "Barcode", qr: "QR" },
  TYPE_ARIA: {
    all: "Type: All, reads every code",
    linear: "Type: Barcode, reads barcodes only, not QR codes",
    qr: "Type: QR, reads QR codes only",
  },
  LIVE_TYPE: {
    all: "Reading all codes.",
    linear: "Reading barcodes only, not QR codes.",
    qr: "Reading QR codes only.",
  },
  PILL_SCANNING_LINEAR: "Point at a barcode. QR is off.",
  PILL_SCANNING_QR: "Point at a QR code",
  PILL_AREA_LINEAR: "Line up one barcode in the frame",
  PILL_AREA_QR: "Line up one QR code in the frame",
  PILL_HINT_LINEAR: "QR codes are skipped. Tap Type to change.",
  PILL_HINT_QR: "Only QR codes are read. Tap Type to change.",
  CHOOSER_TITLE: (count: number) => `${count} codes found`,
  CHOOSER_BODY: "Choose the one to copy.",
  CHOOSER_ROW_ARIA: (n: number, format: string, value: string) => `${n}, ${format}, ${value}`,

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
  HISTORY_COUNT_MIXED: (scans: number, reads: number) =>
    reads === 0
      ? S.HISTORY_COUNT(scans)
      : `${scans} ${scans === 1 ? "scan" : "scans"}, ${reads} ${reads === 1 ? "saved read" : "saved reads"} on this device`,
  HISTORY_ROW_HINT: "Copies the value",
  HISTORY_READ_TAG: "Read",
  HISTORY_READ_HINT: "Opens the text",
  HISTORY_READ_META: (time: string, parts: number, unclear: number, truncated: boolean) =>
    [time, parts > 1 ? `${parts} parts` : "", unclear ? `${unclear} unclear` : "", truncated ? "truncated" : ""].filter(Boolean).join(" \u00b7 "),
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
  CONFIRM_CLEAR_MIXED: (scans: number, reads: number) => {
    if (reads === 0) return S.CONFIRM_CLEAR(scans);
    if (scans === 0) return reads === 1 ? "Clear 1 saved read? This can't be undone." : `Clear all ${reads} saved reads? This can't be undone.`;
    return `Clear all ${scans} ${scans === 1 ? "scan" : "scans"} and ${reads} ${reads === 1 ? "saved read" : "saved reads"}? This can't be undone.`;
  },
  BTN_CANCEL: "Cancel",
  BTN_CLEAR: "Clear",
  HISTORY_EMPTY_TITLE: "No scans yet.",
  HISTORY_EMPTY_BODY: "Your scans show up here, newest first. They stay on this device. Saved reads show up here too.",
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

  // Text mode, verbatim from docs/product-interface/11-text-mode-design.md.
  MODE_BARCODE: "Barcode",
  MODE_TEXT: "Text",
  MODE_READ: "Read",
  MODE_READ_ARIA: "Read mode",
  READ_SHUTTER: "Take photo",
  READ_SHUTTER_ARIA: "Take photo and read the text",
  READ_SHUTTER_BUSY: "Taking photo",
  READ_PILL_READY: "Fill the frame with the text, then tap Take photo",
  READ_SHUTTER_PART: (part: number) => `Take photo of part ${part}`,
  READ_PILL_STEADY: "Hold steady",
  READ_PILL_GLARE: "Glare: tilt the pack",
  READ_PILL_GLARE_LIGHT: "Glare: tilt the pack or turn off Light",
  READ_PILL_DARK: "Too dark: try Light",
  READ_PILL_DARK_NO_LIGHT: "Too dark: find more light",
  READ_PILL_PART: (part: number) => `Part ${part}: point at the next part`,
  READ_BACK_TO_TEXT: "Back to text",
  READ_STAGE_PREPARING: "Preparing photo",
  READ_STAGE_READING: "Reading text",
  READ_STAGE_PERCENT: (percent: number) => `Reading text ${percent}%`,
  READ_STAGE_NOTE: "Large labels take a few seconds.",
  READ_CANCEL: "Cancel",
  READ_FAIL_TITLE: "Couldn't read this",
  READ_FAIL_NONE: "No text found. Point at the printed text and fill the frame.",
  READ_FAIL_SMALL: "The text is too small in the photo. Move closer or pinch to zoom, then try again.",
  READ_FAIL_UNCLEAR: "The photo isn't clear enough. Hold steady, avoid glare, and try the light.",
  READ_FAIL_ERROR: "Something went wrong while reading. Try again.",
  READ_FAIL_RETAKE: "Take another photo",
  READ_TIPS: "Tips for small print",
  READ_TIPS_TEXT: "Hold the phone a hand's width away and pinch to zoom. Tilt the pack to move glare off the text.",
  READ_RESULT_TITLE: "Text from photo",
  READ_SAFETY: "Read on this phone. Check doses, allergens and other important details against the pack.",
  READ_SMALLER: "Smaller",
  READ_LARGER: "Larger",
  READ_SMALLER_ARIA: (size: number) => `Smaller text, size ${size} of 5`,
  READ_LARGER_ARIA: (size: number) => `Larger text, size ${size} of 5`,
  READ_SMALLEST: "Smallest size",
  READ_LARGEST: "Largest size",
  READ_COPY: "Copy",
  READ_COPY_FALLBACK: "Text to copy",
  READ_COPY_FAILED: "Couldn't copy. Select the text and copy it.",
  READ_UNCLEAR_SUFFIX: " (unclear)",
  READ_UNCLEAR_SPEECH: ", unclear, check the pack",
  READ_UNREADABLE: "This part was too small to read.",
  READ_STEP_ORDER: (numbers: string) => `Step numbers on the pack: ${numbers}. Check the order.`,
  READ_SPEECH_STEP: (number: number, text: string) => `Step ${number}. ${text}`,
  READ_DONE: "Done",
  READ_PART: (part: number) => `Part ${part}`,
  READ_PART_ADDED: (part: number) => `Part ${part} added.`,
  READ_ADD_MORE: "Add more",
  READ_RETAKE: "Retake",
  READ_RETAKE_PART: (part: number) => `Retake part ${part}`,
  READ_CONFIRM_CLOSE: "Close without saving? This read will be lost.",
  READ_DISCARD: "Discard",
  READ_KEEP_READING: "Keep reading",
  READ_SAVE: "Save",
  READ_SAVED: "Saved",
  READ_SAVE_CLOSE: "Save and close",
  READ_SAVED_STATUS: "Saved to History",
  READ_SAVE_FAILED: "Couldn't save. Storage on this device is full or turned off.",
  READ_TRUNCATED: "This read was too long to save in full. The end is missing.",
  READ_DELETE: "Delete",
  READ_CONFIRM_DELETE: "Delete this read? This can't be undone.",
  READ_DELETED: "Read deleted.",
  READ_DELETE_FAILED: "Couldn't delete this read. Try again.",
  READ_ALOUD: "Read aloud",
  READ_PAUSE: "Pause",
  READ_RESUME: "Resume",
  READ_STOP: "Stop",
  READ_SHOW_CURRENT: "Show current sentence",
  READ_ALOUD_DESC: "Reads the text with the phone's voice. Screen reader users can read the text directly.",
  READ_ALOUD_NONE: "Read aloud isn't available on this device",
  READ_ALOUD_ERROR: "Reading stopped because speech failed.",
  READ_STOPPED: "Reading stopped",
  MODE_BARCODE_ARIA: "Barcode mode",
  MODE_TEXT_ARIA: "Text mode",
  PATTERN_CTRL: (pattern: string) => `Pattern: ${pattern}`,
  PATTERN_CTRL_EMPTY: "Choose a pattern",
  PATTERN_CTRL_ARIA: (pattern: string) => `Pattern: ${pattern}. Change pattern`,
  PATTERN_SUMMARY: (pattern: string) => `Looking for ${pattern}`,
  TEXT_PILL_READY: "Point at text",
  TEXT_PILL_READING: "Reading text",
  TEXT_PILL_HINT: "Hold the line inside the guide",
  TEXT_LOAD: "Loading text scanner",
  TEXT_LOAD_PERCENT: (percent: number) => `Loading text scanner ${percent}%`,
  TEXT_LOAD_FAILED: "Text scanner didn't load",
  TEXT_READ_FAILED: "Text scanner failed. Try again.",
  TEXT_PATTERN_SLOW: "Pattern too slow. Try again or change the pattern.",
  TEXT_RETRY: "Try again",
  PATTERN_TITLE: "Choose a pattern",
  PATTERN_RECENT: "Recent",
  PATTERN_RECENT_EMPTY: "No recent patterns",
  PATTERN_ACTIVE: "Active",
  PATTERN_STORAGE_OFF: "Recent patterns aren't available on this device.",
  PATTERN_CODE: "Code",
  PATTERN_CODE_HINT: "Start, contains, end, length, letters, numbers, or symbols",
  PATTERN_DIGITS: "Exactly digits",
  PATTERN_ADVANCED: "Advanced",
  PATTERN_CUSTOM: "Custom pattern",
  PATTERN_LABEL_START: (prefix: string) => `Starts ${prefix}`,
  PATTERN_LABEL_CONTAINS: (contains: string) => `Contains ${contains}`,
  PATTERN_LABEL_END: (suffix: string) => `Ends ${suffix}`,
  PATTERN_LABEL_LENGTH: (length: number) => `${length} chars`,
  PATTERN_LABEL_DIGITS: (count: number) => (count === 1 ? "1 digit" : `${count} digits`),
  PATTERN_LABEL_CUSTOM: (source: string) => `Custom pattern: ${source}`,
  PATTERN_TARGET_CODES: "codes",
  PATTERN_TARGET_LENGTH: (length: number) => `${length}-character `,
  PATTERN_TARGET_STARTING: (prefix: string) => `starting with ${prefix}`,
  PATTERN_TARGET_CONTAINING: (contains: string) => `containing ${contains}`,
  PATTERN_TARGET_ENDING: (suffix: string) => `ending with ${suffix}`,
  PATTERN_TARGET_DIGITS: (count: number) => `${count}-digit numbers`,
  PATTERN_TARGET_CUSTOM: (source: string) => `text matching ${source}`,
  PATTERN_PREFIX: "Starts with (optional)",
  PATTERN_PREFIX_HELP: "Case-sensitive, 1–16 letters, digits, or - _ /.",
  PATTERN_CONTAINS: "Contains (optional)",
  PATTERN_CONTAINS_HELP: "Case-sensitive, 1–16 letters, digits, or - _ /.",
  PATTERN_SUFFIX: "Ends with (optional)",
  PATTERN_SUFFIX_HELP: "Case-sensitive, 1–16 letters, digits, or - _ /.",
  PATTERN_TOTAL_LENGTH: "Length (optional)",
  PATTERN_TOTAL_LENGTH_HELP: "Counts every character, including symbols.",
  PATTERN_CHARACTERS: "Characters",
  PATTERN_CHARS_LETTERS: "Letters",
  PATTERN_CHARS_NUMBERS: "Numbers",
  PATTERN_CHARS_SYMBOLS: "Symbols",
  PATTERN_CHARS_HELP: "Symbols are characters like - _ / ( ).",
  PATTERN_CHARS_SUMMARY_ANY: "Matches any characters.",
  PATTERN_CHARS_SUMMARY_SYMBOLS: "Symbols only.",
  PATTERN_CHARS_SUMMARY_LETTERS: "Letters only.",
  PATTERN_CHARS_SUMMARY_NUMBERS: "Numbers only.",
  PATTERN_CHARS_SUMMARY_LETTERS_NUMBERS: "Letters and numbers, at least one of each.",
  PATTERN_CHARS_SUMMARY_LETTERS_SYMBOLS: "Letters, symbols allowed.",
  PATTERN_CHARS_SUMMARY_NUMBERS_SYMBOLS: "Numbers, symbols allowed.",
  PATTERN_CHARS_SUMMARY_ALL: "Letters and numbers, at least one of each. Symbols allowed.",
  PATTERN_DIGIT_COUNT: "Number of digits",
  PATTERN_REGEX: "Regular expression",
  PATTERN_REGEX_HELP: "Enter a pattern without surrounding slashes.",
  PATTERN_USE: "Use pattern",
  PATTERN_CANCEL: "Cancel",
  PATTERN_EDIT: "Edit",
  PATTERN_EDIT_ARIA: (pattern: string) => `Edit ${pattern}`,
  PATTERN_REMOVE: "Remove",
  PATTERN_REMOVE_ARIA: (pattern: string) => `Remove ${pattern}`,
  PATTERN_RECENT_ARIA: (pattern: string) => `Use ${pattern}`,
  PATTERN_RECENT_ACTIVE_ARIA: (pattern: string) => `Use ${pattern}, active`,
  PATTERN_REMOVE_CONFIRM: (pattern: string) => `Remove ${pattern}?`,
  PATTERN_REMOVE_CANCEL: "Cancel",
  PATTERN_REMOVE_OK: "Remove",
  PATTERN_ERROR_PREFIX: "Use 1–16 letters, digits, or - _ / for the start.",
  PATTERN_ERROR_CONTAINS: "Use 1–16 letters, digits, or - _ / for contains.",
  PATTERN_ERROR_SUFFIX: "Use 1–16 letters, digits, or - _ / for the end.",
  PATTERN_ERROR_RULE: "Add a start, contains, end, or character rule.",
  PATTERN_ERROR_DIGITS: "Enter a number of digits.",
  PATTERN_ERROR_LENGTH: "Length must be longer than the start and end combined.",
  PATTERN_ERROR_RANGE: (min: number, max: number) => `Enter a length from ${min} to ${max}.`,
  PATTERN_ERROR_REGEX_EMPTY: "Enter a regular expression.",
  PATTERN_ERROR_REGEX_INVALID: "This regular expression isn't valid. Check the symbols.",
  PATTERN_ERROR_REGEX_BROAD: "This pattern matches empty or almost any text. Make it more specific.",
  RESULT_TEXT_TAG: "Text",
  RESULT_TEXT_PATTERN: (pattern: string) => `Pattern: ${pattern}`,
  HISTORY_TEXT_DETAIL: (pattern: string, time: string) => `${pattern} · ${time}`,
  LIVE_TEXT_LOADING: "Loading text scanner.",
  LIVE_TEXT_PROGRESS: (percent: number) => `Text scanner ${percent}% loaded.`,
  LIVE_TEXT_READY: (pattern: string) => `Text scanner ready. Looking for ${pattern}.`,
  LIVE_TEXT_HINT: "No match yet. Hold the line inside the guide.",
  LIVE_TEXT_FAILED: "Text scanner didn't load. Try again or use Barcode mode.",
  LIVE_PATTERN_ACTIVE: (pattern: string) => `Looking for ${pattern}.`,
  LIVE_PATTERN_REMOVED: (pattern: string) => `${pattern} removed. Choose a pattern to scan text.`,
  LIVE_PATTERN_REMOVED_OTHER: (pattern: string) => `${pattern} removed.`,
  LIVE_TEXT_MATCH_COPIED: (value: string, pattern: string) =>
    `Text scanned: ${value}. Copied to clipboard. Pattern: ${pattern}.`,
  LIVE_TEXT_MATCH_NOT_COPIED: (value: string, pattern: string) =>
    `Text scanned: ${value}. Not copied. Use the Copy button. Pattern: ${pattern}.`,
  // {copyStatus} values for LIVE_TEXT_MATCH_LONG, worded as the barcode ones.
  LIVE_TEXT_STATUS_COPIED: "Copied to clipboard.",
  LIVE_TEXT_STATUS_NOT_COPIED: "Not copied. Use the Copy button.",
  LIVE_TEXT_MATCH_LONG: (length: number, copyStatus: string, pattern: string) =>
    `Text scanned, ${length} characters. ${copyStatus} Pattern: ${pattern}.`,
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
