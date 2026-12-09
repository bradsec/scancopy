# Barcoda: session brief

Shared rules and acceptance scenarios for every step in this workflow.

## Product

A web app, hosted on Cloudflare Pages as static files, that uses the phone
camera to scan a barcode and copies the decoded text to the clipboard.
Modern, clean, simple, fast to use. One job, done in as few taps as possible.

## Decisions already made by the user (do not reopen)

- Targets: iPhone (Safari, iOS 17+) and Android (Chrome). Desktop browsers
  with a webcam should work but are secondary.
- Formats: all common: EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39,
  Code 93, ITF, Codabar, QR, Data Matrix, PDF417, Aztec.
- Decoding: hand-written app code; decoding itself uses the native
  `BarcodeDetector` API where it exists and the MIT-licensed
  `barcode-detector` polyfill (npm `barcode-detector`, backed by
  `zxing-wasm`, MIT) elsewhere. Verify current version, license, and API
  from the package's own README/docs before use. Self-host the .wasm file
  in the build output; do not load it from a third-party CDN at runtime.
- After a successful scan: pause scanning, show the result, copy it, offer
  "Scan again". Keep a short local history (localStorage, newest first,
  capped, clearable).
- Language: TypeScript. Build: Vite (vanilla TS, no UI framework). Output
  is static `dist/` deployable to Cloudflare Pages.

## Acceptance scenarios

1. iPhone Safari, first visit: user opens URL, taps one Start button, grants
   camera permission, rear camera preview fills the screen.
2. Android Chrome, first visit: same as 1.
3. Return visit with permission already granted: camera starts with at most
   one tap.
4. User points at an EAN-13 on a product: within about 1 s the app detects
   it, vibrates (where supported), freezes, shows the value and format, and
   the value is on the clipboard.
5. Same for a QR code containing a URL: value shown as text, copied; the app
   does not auto-open the URL.
6. Clipboard write rejected (iOS Safari may require a user gesture): the app
   shows the result with a large "Copy" button; one tap copies and confirms.
   The app never claims "Copied" unless the write succeeded.
7. Camera permission denied: clear message explaining how to re-enable it in
   browser settings, plus a retry button.
8. No camera / insecure context (http): clear message; no blank screen.
9. User taps "Scan again": scanning resumes without re-requesting permission.
10. History: past scans list with tap-to-copy and a clear-all control;
    persists across reloads; stored only on the device.
11. Low light: torch toggle shown only when the track supports it.
12. Multiple rear cameras: a camera switch control if more than one exists.
13. Page hidden (app switch / lock): camera stops; resumes on return.
14. Works one-handed in portrait; respects safe areas (notch, home bar);
    supports light and dark mode via prefers-color-scheme.
15. Accessible: WCAG 2.2 AA; result announced to screen readers via a live
    region; all controls keyboard and screen-reader operable; reduced motion
    respected.

## Shared session rules

- Project root: /home/mark/Code/barcoda. Not a git repo. No step runs git
  init, commit, branch, stash, or reset. The orchestrator owns git.
- Package manager: npm. Toolchain: Node from PATH. Check `node -v` first.
- Commands: `npm install`, `npm run build`, `npm run typecheck`
  (`tsc --noEmit`), `npm run dev`. Kill any dev/preview server you start
  before finishing.
- No secrets, analytics, trackers, or third-party runtime requests. No data
  leaves the device.
- No emojis in code, comments, docs. No em dashes in docs.
- Each step writes its report to docs/product-interface/NN-<role>.md and
  lists anything left unverified (a real phone camera is not available in
  this environment; say so rather than claiming device behavior).

## Decisions on design open questions (orchestrator, per user "go with recommendation")

- History cap: 50 entries.
- Several codes in frame: pick the one closest to the frame centre; no picker.
- Dark mode: value label stays white (the printed-label idea holds).
- Screen readers: read the value as normal text; no digit-by-digit spelling.
