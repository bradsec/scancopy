# Session rules: code type lock, code chooser, read modes (2026-12-10)

Project: scancopy, /home/mark/Code/barcoda. Vite 8 + vanilla TypeScript, static site on GitHub Pages (https://bradsec.github.io/scancopy/). Product and design docs: PRODUCT.md, DESIGN.md, README.md, docs/product-interface/.

- Git is owned by the lead. Do not branch, commit, stash, reset, or push. Untracked docs/ notes are expected.
- Prefix shell commands with `rtk`.
- Tests: `rtk npm test` (node --test, files in tests/). Build and type-check: `rtk npm run build`.
- Screens: `PLAYWRIGHT_MODULE=/home/mark/.npm/_npx/420ff84f11983ee5/node_modules/playwright/index.mjs node scripts/screens.mjs` after a build (Chromium device emulation, fake camera clips from scripts/make-test-video.py and scripts/make-text-video.py). Headless Chromium has no native BarcodeDetector; the ponyfill (zxing-wasm) runs.
- Do not leave dev servers or browsers running.
- Constraints: no new dependencies unless a brief allows it; CSP in index.html and public/_headers unchanged unless a finding requires it; no inline styles in markup; no em dashes or emojis in code or docs; keep user-facing strings in src/strings.ts; match existing code style.
- User decisions not to undo: no camera Switch control; Text "Starts with" is case-sensitive; 1.5 s SCAN_PAUSE_MS; OCR thresholds 70/60 and 3 reads; Scan area cycle 1/1, 2/3, 1/2, 1/4 per mode; localStorage keys kept from the barcoda era; pinch zoom with reset control and zoom badge (commits 5cef364, 57e277e, 010f40e); video uses object-fit: cover.
- Real iOS/Android devices cannot be run here; mark device-only behaviour as unverified.
