# Text mode (OCR pattern scan): feature brief

User request (2026-12-10): besides barcodes, scan an area of printed text and pick out one code that matches a pattern, copy it, and save it to History.

Examples from the user:
- Report number starting with letters: "QP123456789". The user sets "starts with QP" and the app finds the full string.
- Part number by length: "123456789". The user sets "a 9 digit number" and the app finds it.

Decisions (fixed):
- Mode switch on the scanner: Barcode | Text. Barcode mode is unchanged.
- Engine: tesseract.js 7.0.0 (Apache-2.0), self-hosted, offline. No CDN, no server, no data leaves the device.
  - English data: @tesseract.js-data/eng 1.0.0, 4.0.0_best_int/eng.traineddata.gz (~2.95 MB).
  - Core: tesseract.js-core 7.x, LSTM variants.
  - Worker: dist/worker.min.js with workerBlobURL: false, so CSP needs only worker-src 'self'.
  - All OCR assets load lazily the first time Text mode is used.
- OCR only the viewfinder region, throttled (one recognition in flight at a time).
- A match must repeat on 2 consecutive reads before it is accepted.
- For digit-only parts of a pattern, normalize the common confusions: O->0, I/l->1, S->5, B->8.
- Pattern types:
  1. Starts with <letters> then digits. Optional total length; if not set, take the full run of digits/letters.
  2. Exactly N digits.
  3. Custom pattern (regular expression), as an advanced option.
- On a match: same as a barcode (freeze, outline the match box, beep, vibrate, copy, add to History). The History entry is labelled "Text" and shows the pattern used.
- Remember the last pattern. Keep a list of recently used patterns (cap 8, newest first, dedupe) for one-tap selection. All stored in localStorage only.
- Several matches in view: pick the one closest to the viewfinder centre.

Acceptance scenarios:
- T1: iPhone, Text mode, pattern "starts with QP", printed report in view. "QP123456789" is copied and in History within about 2 s of holding steady.
- T2: pattern "9 digits"; a page with 123456789 and other numbers of other lengths. Only the 9-digit one is taken.
- T3: first switch to Text mode shows a loading state with progress until OCR is ready; a load failure shows a clear message with retry; Barcode mode still works.
- T4: recent patterns appear as quick chips/rows; tapping one makes it active immediately; the last pattern persists across reloads.
- T5: invalid custom regex is rejected inline with a plain message; patterns that would match empty or everything are rejected.
- T6: iPad and iPhone, portrait and landscape, light and dark, keyboard and screen reader operable, reduced motion respected.
