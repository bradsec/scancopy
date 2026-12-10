# Full review session rules

Project: scancopy, /home/mark/Code/barcoda. Vite 8 + vanilla TypeScript, static site on GitHub Pages (https://bradsec.github.io/scancopy/). Product and design docs: PRODUCT.md, DESIGN.md, README.md, docs/product-interface/.

- Git is owned by the lead. Do not branch, commit, stash, reset, or push. Untracked docs/ notes are expected.
- Prefix shell commands with `rtk`.
- Tests: `rtk npm test` (node --test). Build and type-check: `rtk npm run build`.
- Screens: `PLAYWRIGHT_MODULE=/home/mark/.npm/_npx/420ff84f11983ee5/node_modules/playwright/index.mjs node scripts/screens.mjs` (Chromium device emulation, fake camera).
- Do not leave dev servers or browsers running.
- Constraints: no new dependencies; CSP in index.html and public/_headers unchanged unless a finding requires it; no inline styles; no em dashes or emojis in code or docs; keep user-facing strings in src/strings.ts.
- User decisions not to undo: no camera Switch control; Text "Starts with" is case-sensitive; 1.5 s SCAN_PAUSE_MS; OCR thresholds 70/60 and 3 reads; Scan area cycle 1/1, 2/3, 1/2, 1/4 per mode; localStorage keys kept from the barcoda era.
- Real iOS/Android devices cannot be run here; mark device-only behaviour as unverified.
