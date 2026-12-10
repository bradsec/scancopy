# Code review: scancopy (full repository)

Reviewed ref: HEAD `1d6cf26` plus the working-tree changes listed in section 3. Git is owned by the lead: no branch, commit, or stash was made. Pre-existing uncommitted state: untracked `docs/full-review/` only.

## 1. Inventory, sources, risk map

### Languages and versions

| Language / tool | Version | Source |
|---|---|---|
| TypeScript (src, tests, vite.config.ts) | 7.0.2, `strict`, target ES2022 | package-lock.json, tsconfig.json |
| Node.js (tests run TS by type stripping) | 22.19.0 local; `22` in CI | `node --version`, .github/workflows/pages.yml:24 |
| Vite | 8.4.2 | package-lock.json |
| tesseract.js / tesseract.js-core | 7.0.0 / 7.0.0 | package-lock.json |
| zxing-wasm, barcode-detector | 3.1.8, 3.2.5 | package-lock.json |
| @tesseract.js-data/eng | 1.0.0 | package-lock.json |
| wrangler (dev) | 4.172.1 | package-lock.json |
| HTML/CSS | n/a | index.html, src/styles.css |
| JavaScript ESM (scripts/screens.mjs) | Node 22 | scripts |
| Python 3 (scripts/make-*-video.py) | unknown | scripts |
| POSIX sh (scripts/icons.sh) | unknown | scripts |
| GitHub Actions YAML | actions/checkout@v7, setup-node@v7, configure-pages@v6, upload-pages-artifact@v5, deploy-pages@v5 | pages.yml |

No formatter or linter config exists (no ESLint, Prettier, Ruff, ShellCheck). The type checker (`tsc --noEmit` in `npm run build`) is the only enforced standard.

### Standards sources

- Project: CLAUDE-level session rules (`docs/full-review/00-session.md`), DESIGN.md, PRODUCT.md, README.md, tsconfig.json. These settled every standards question below; no finding depends on external guidance.
- Dependency currency: `npm view <pkg> version` against the npm registry, run 2026-12-10. Every runtime and dev dependency is on the latest published version. `npm audit` and `npm audit --omit=dev`: "found 0 vulnerabilities" (2026-12-10).
- Web search was not used. Node 22 support status and GitHub Actions major versions are recorded under section 6.

### Risk map and depth

| Area | Risk driver | Depth |
|---|---|---|
| src/main.ts camera lifecycle, visibility/pagehide/pageshow, `starting`, `resumeOnReturn`, loop tokens, scan pause timer | concurrency, no automated tests | in depth |
| src/main.ts barcode tick, Scan area crop and coordinate mapping (`guideCrop`, crop rescale, outline) | coordinate math | in depth |
| src/main.ts OCR loop (`textTick`, `onTextMatch`, `ensureOcr`), error paths | async errors, worker lifecycle | in depth |
| src/main.ts pattern panel (inline remove confirm, edit, history.pushState/popstate), history panel and clear | state and focus | in depth |
| src/camera.ts generation guard | race | in depth |
| src/ocr.ts Worker capture, error race, reset | leaks | in depth (verified `node_modules/tesseract.js/src/createWorker.js:19-46`: no `await` before `spawnWorker`, so the synchronous `window.Worker` swap captures it) |
| src/patterns.ts, pattern-matcher.ts, pattern-worker.ts | untrusted user regex, OCR text | in depth |
| src/decoder.ts, scan-area.ts, history.ts, pattern-store.ts, text-confirm.ts, ocr-preprocess.ts, beep.ts | storage input, parsing | in depth |
| index.html CSP, public/_headers, vite.config.ts (dev middleware, asset emit) | security boundary | in depth |
| src/strings.ts, app-name.ts | copy, dead keys | swept |
| tests/*.test.ts | coverage | swept |
| scripts/screens.mjs, icons.sh, make-*-video.py | dev-only tooling | swept |
| .github/workflows/pages.yml, README.md, DESIGN.md | CI and docs | swept |
| src/styles.css | style | swept for the mode-row layout only; not reviewed further (owned by the accessibility and design passes) |
| public/ images, manifest, robots, sitemap | static assets | manifest swept; images not reviewed (binary) |

Clean, no change needed: src/camera.ts, src/decoder.ts, src/text-confirm.ts, src/ocr-preprocess.ts, src/beep.ts, src/history.ts, src/pattern-store.ts, src/ocr.ts, vite.config.ts (dev middleware serves only the fixed map in `ocrFiles()`), index.html CSP (all DOM writes use `textContent` or form values; no `innerHTML`, `eval`, or `new Function` in src or index.html), scripts/icons.sh, scripts/make-*-video.py. The largest file, src/main.ts (1522 lines), has no project limit; see CR-09.

## 2. Findings

ID | SEVERITY | file:line | problem | impact | evidence/source | proposed fix | CONFIDENCE
---|---|---|---|---|---|---|---
CR-01 | MEDIUM | src/main.ts:1084 (HEAD) | A custom pattern that exceeds the 50 ms match budget set `ocrState = "failed"`, which hides the Pattern control (`renderTextChrome`, now src/main.ts:959). The pill says "Pattern too slow. Try again or change the pattern." but the user cannot change it; Try again reruns the same pattern and fails again. | User is stuck in Text mode with a bad pattern until reload or a lucky tap in the brief window after Try again. Contradicts DESIGN.md:202 (Try again replaces Pattern only when the scanner failed to load). | Browser check on a HEAD build: seeded pattern `((\w\|\d\|[0-9])+)+!` with the fake text camera gave `patternHidden: true`; after Try again the pill stayed on the slow message and focus fell to `body`. | Keep `ocrState` ready; add a `matchFailed` flag that shows Try again beside Pattern; Try again resumes scanning; `resumeText` clears the flag. | HIGH
CR-02 | MEDIUM | src/main.ts:1083 (HEAD) | Any non-timeout error from the pattern worker ("Pattern worker failed to start" after 2 s, or `onerror`) ran `reader.reset()`, terminating a healthy OCR worker and forcing a full reload of the 3.9 MB core plus language data on Try again. | A slow worker start on a loaded phone tears down OCR for an unrelated failure. | src/pattern-matcher.ts:37-38 reject with those messages; HEAD catch block reset the reader for everything except "Pattern too slow". | Track whether the read or the match stage threw; reset the reader and set `failed` only for a read error. | HIGH
CR-03 | LOW | src/main.ts:707 | A second Scan again click or Escape during the 300 ms close animation runs `scanAgain` twice; the second run reads `current` after the first cleared it and sets `ignoredValue = null`. | The 2 s rescan cooldown is lost, so the same code can be read again at the 1.5 s resume. | `closeDialog` (src/main.ts:250) awaits up to `DUR_BASE_MS + 100`; `scanAgain` set `ignoredValue` after the await. | Return early when the result dialog already has the `closing` class. | HIGH
CR-04 | LOW | src/main.ts:889 | History opened from the start screen while a return-visit auto start (`boot`, src/main.ts:1517) completes: on close, `historyOrigin === "message"` skips `resumeScanning` and focuses a button inside the now-hidden message screen. | Live video shows with no detection loop and focus lost. Needs a tap on History within the getUserMedia window, so rare. | `startCamera` -> `showCameraView` hides `#message` while `#history` is modal; `resumeScanning` returns early while history is open. | Resume when the camera view is visible, whatever the origin. | MED
CR-05 | LOW | src/main.ts:1116 | Local `const current` in `textTick` shadowed the module-level `current` result state. | Maintenance hazard in the most stateful function. | HEAD src/main.ts:1099 vs src/main.ts:157. | Rename to `fresh`. | HIGH
CR-06 | LOW | src/patterns.ts:107 | User-facing pattern labels ("Starts with", "digits", "Custom pattern:") lived outside src/strings.ts. | Breaks the session rule that user strings live in src/strings.ts. | 00-session.md constraints. | Move to `S.PATTERN_LABEL_*`; outputs unchanged (covered by tests/patterns.test.ts:40-64). | HIGH
CR-07 | LOW | src/strings.ts:82,170 (HEAD) | `HISTORY_ROW_META` and `HISTORY_TEXT_META` were unused. | Dead copy drifts from the UI. | grep over src, scripts, index.html; no `S[...]` dynamic lookups of S. | Delete. | HIGH
CR-08 | MEDIUM | .github/workflows/pages.yml:25-26 | The deploy job runs `npm ci` and `npm run build` but never `npm test`. | A failing unit test can still deploy to production. | pages.yml has no test step. | Add `- run: npm test` before `npm run build`. Not applied: file is outside this pass's ownership. | HIGH
CR-09 | MEDIUM | src/main.ts:1-1522 | One module holds camera lifecycle, barcode loop, result sheet, history panel, OCR loop, and pattern panel, all as module-level side effects; none of the lifecycle or race logic has an automated test. | The highest-risk code (visibility, loop tokens, pause timer, dialog stacking) can only be verified by the screenshot script or by hand. | No test imports main.ts; tests/ covers only pure modules. | Roadmap: extract the camera and scan-loop state machine (`startCamera`, `resumeScanning`, `suspendCamera`, `resumePending`) into a module that takes its DOM and Camera as parameters, then unit-test the visibility and start/stop races. | MED
CR-10 | LOW | src/pattern-matcher.ts:28 | Every custom-pattern match spawns and terminates a new module Worker, once per OCR read. | Extra worker start cost on each read (about 6 per second ceiling); not measured. | Code path. | Roadmap: keep one warm worker and replace it only after a timeout. | MED
CR-11 | LOW | package.json:21 | `wrangler` is a dev dependency that no script, config, or doc references. | Large install for CI and contributors. | grep over the repo excluding node_modules and the lockfile. SUSPECTED: may be run by hand for Cloudflare Pages. | Confirm with the owner; remove if unused. | LOW
CR-12 | LOW | public/_headers:2 | On GitHub Pages (the primary deployment, README.md:25) `_headers` is not applied, so `frame-ancestors`, `Permissions-Policy`, `Referrer-Policy`, and `nosniff` are absent; a meta CSP cannot set `frame-ancestors`. | Another site can frame the scanner; impact is low because the page holds no credentials and the camera prompt names the origin. | README.md:25 states GitHub Pages uses the meta CSP. | Accept, or serve from a host that applies headers (Cloudflare Pages already reads `_headers`). | MED
CR-13 | LOW | src/strings.ts:7 | `META_DESC` and the manifest say "Works offline on your device", but there is no service worker, so the app does not load without a network. | Misleading store and search copy. | grep: no `serviceWorker` in src or index.html. | Product call: reword to "Runs on your device" or add offline caching. | HIGH
CR-14 | LOW | src/scan-area.ts:28 | During the one-time migration from `barcode-narrow-v1`, a throwing `setItem` (quota) propagates to the caller in src/main.ts:171, which then drops the parsed areas for the session. | Saved Scan area ignored for one session on a full storage quota. | Code path; storage stays unchanged so the next load retries. | Wrap the migration write in try/catch. | MED
CR-15 | LOW | tests/ | No unit tests for src/history.ts, src/scan-area.ts, or src/pattern-store.ts, which parse untrusted localStorage. | Parsing regressions would go unnoticed. | tests/ lists five files, none for these modules. | Add focused tests with a fake Storage. | HIGH

No CRITICAL or HIGH findings. Security: no reachable injection path. Untrusted inputs (localStorage, OCR text, barcode payloads, user regex) are rendered with `textContent`, validated through `buildPattern`/`parsePattern`/`isEntry`, and the user regex runs in a terminable worker with a 4096-character input cap (src/pattern-matcher.ts:3-24).

## Roadmap (plan)

- CR-01: `matchFailed` flag, S, risk low. Done.
- CR-02: read/match stage flag, S, risk low. Done.
- CR-03, CR-04, CR-05, CR-06, CR-07: guards, rename, string moves, S, risk low. Done.
- CR-08: one CI line, S, risk low. Lead to apply.
- CR-09: extract lifecycle module and add tests, L, risk MED (behavior-preserving refactor of the most stateful code).
- CR-10: warm worker reuse, M, risk low.
- CR-11: owner decision, S.
- CR-12, CR-13: product or hosting decision, S.
- CR-14: try/catch, S, risk low.
- CR-15: tests only, S.

## 3. Fixes applied (git owned by lead; files listed)

- CR-01, CR-02, CR-03, CR-04, CR-05 -> src/main.ts
- CR-06 -> src/patterns.ts, src/strings.ts
- CR-07 -> src/strings.ts
- CR-01 regression check -> scripts/screens.mjs (new slow-pattern block after the Text shots)

## 4. Test and tool evidence

Baseline (HEAD, before changes):

```
# tests 29
# pass 29
# fail 0
✓ built in 120ms
```

Final (working tree):

```
# tests 29
# pass 29
# fail 0
✓ built in 94ms
```

- `npm run build` runs `tsc --noEmit` (TypeScript 7.0.2) then `vite build`: no errors before or after.
- `npm audit` and `npm audit --omit=dev`: found 0 vulnerabilities.
- Screens script (`node scripts/screens.mjs`, Chromium fake camera), run on a scratch copy of the working tree so tracked screenshots under docs/product-interface/screens were not rewritten: exit 0.
- New regression check (slow custom pattern) run against a HEAD build with the updated script: exit 1 with

```
Problems:
slow pattern: Pattern hidden true, Try again hidden false
slow pattern: Try again shows "Point at text"
```

  and against the working tree: exit 0.
- Unit tests: no new unit tests. CR-01..CR-05 live in DOM-bound module code with no test seam (CR-09); CR-06 is covered by the existing label assertions in tests/patterns.test.ts:40-64, which pass unchanged.
- No dev servers or browsers left running (`pgrep` checked).

## 5. Remaining risks and deferred items

- CR-08: outside this pass's file ownership; one-line CI change for the lead.
- CR-09: large refactor; not small or obviously safe.
- CR-10: performance change without a device measurement to justify it.
- CR-11: needs owner confirmation that wrangler is unused.
- CR-12: hosting decision.
- CR-13: user-facing copy is a product decision.
- CR-14, CR-15: small but not bugs on a realistic path; left on the roadmap to keep this pass focused.

## 6. Unverified

- CR-03 and CR-04 have source traces only; no browser reproduction of the double-click or the auto-start race.
- CR-02 has a source trace only; the pattern-worker start failure was not fault-injected.
- CR-11 is SUSPECTED (manual CLI use possible).
- Real iOS and Android behavior (visibility, pagehide/pageshow, torch, clipboard gesture rules, OCR speed) not run.
- Unverified recollection, not checked this session: Node.js 22 is an LTS line with end of life in April 2027; the GitHub Actions major versions in pages.yml are current. Web search was not used.
- src/styles.css and binary assets in public/ were not reviewed in depth.

## 7. Docs and changelog

None. The fixes restore documented behavior (DESIGN.md:202); no README or DESIGN change is needed, and the project has no changelog.

## Round 2

Scope: accessibility findings A01-A06, A08, A09 from 02-accessibilityauditor.md, the A07 design decision, CR-08, CR-13, and the Slate + Indigo palette.

### Fixed

- A01: Area name now starts with its label, "Area 1/4, quarter height" (src/strings.ts `CTRL_AREA_ARIA`, both call sites in src/main.ts). DESIGN.md updated.
- A02: `#pill` and `#text-status` share one `.camera-top` flex column (index.html, src/styles.css); the fixed 44px offset is gone.
- A03: `.panel-actions` wraps with the primary at `flex: 1 1 12rem`; `.action-row` uses `repeat(auto-fit, minmax(min(100%, 9rem), 1fr))`. The column confirm bar keeps `flex-wrap: nowrap`. The first screens run showed wrapping there made Cancel and Clear about 120px tall, and nowrap fixed it.
- A04: `flashPill` and the barcode 8-second hint now announce; "Get ready" stays silent.
- A05: question reads "Remove {pattern}?"; the confirm is `role="group"` labelled by the question; every removal is announced ("{pattern} removed.", or the longer message when the active pattern was removed).
- A06: active row named "Use {pattern}, active"; Pattern control named "Pattern: {pattern}. Change pattern".
- A07: Light keeps the static label and name "Light" with `aria-pressed`; `CTRL_LIGHT_ON` and the label swap are removed. DESIGN.md updated.
- A08: `#row-hint` moved inside `#history`, text "Copies the value"; `CTRL_HISTORY_ARIA` uses "1 scan".
- A09: camera progress bar `aria-labelledby="pill"`, panel bar `aria-labelledby="patterns-load-text"`.
- CR-08: `npm test` runs before `npm run build` in .github/workflows/pages.yml.
- CR-13: META_DESC (meta, OG, and Twitter via the build) and the manifest now say "Runs on your device." README had no offline claim.
- Palette: Slate + Indigo tokens in src/styles.css and DESIGN.md. The yellow is replaced in the primary buttons, panel progress, focus ring, and Text tag (theme `accent`/`accent-tint`). Camera chrome uses new theme-independent tokens: `cam-accent` #818CF8 for the selected mode, pressed circles, and camera progress, and `cam-lock` #A5B4FC with a #0B1020 edge for lock corners and the canvas outline (src/main.ts `strokeOutline`). `accent-edge` was removed: light accent reaches 6.0:1 on bg. Danger hover and active colours are now tokens. Theme-color metas, the manifest colours, icon.svg/favicon.svg (indigo field, white glyph; dark glyph on #4F46E5 is only 2.8:1), and scripts/icons.sh were updated, and the PNGs were regenerated with inkscape and magick.

Deviations from the brief, both forced by contrast: dark `border-control` is #64748B, not #475569 (1.9:1 on surface fails 3:1); light `border-control` is #64748B, not #94A3B8 (2.6:1). Light `error` text is #BE123C, not #E11D48 (4.28:1 on error-tint fails 4.5:1); `error-fill` stays #E11D48 with white text at 4.7:1.

### Contrast (WCAG 2.x luminance formula, computed this session)

| Pair | Light | Dark |
|---|---|---|
| text on bg / surface | 17.06 / 17.85 | 16.30 / 13.35 |
| text-muted on bg / surface / accent-tint | 7.24 / 7.58 / 6.78 | 6.96 / 5.71 / 5.10 |
| text on accent-tint / error-tint | 15.97 / 16.25 | 11.94 / 14.25 |
| on-accent on accent (hover, active) | 6.29 (7.90, 9.93) | 6.35 (9.50, 12.69) |
| accent on surface / bg | 6.29 / 6.01 | 4.90 / 5.98 |
| error on surface / error-tint | 6.29 / 5.72 | 5.44 / 5.80 |
| white on error-fill (hover, active) | 4.70 (6.29, 8.02) | same |
| success on bg / surface | 5.15 / 5.39 | 10.25 / 8.40 |
| border-control on surface (UI 3:1) | 4.76 | 3.07 |
| focus-ring on bg / surface / accent-tint | 6.01 / 6.29 / 5.62 | 8.96 / 7.34 / 6.56 |
| label-ink on label-paper | 17.85 | 17.85 |
| on-cam-accent on cam-accent / cam-accent on black / cam-lock on black | 6.35 / 7.04 / 10.53 | same |

Below 3:1, not required for text buttons (Understanding SC 1.4.11): dark `border-control` on `accent-tint` (2.75) on the active row's Edit and Remove.

### Results

- `rtk npm test`: `# tests 29`, `# pass 29`, `# fail 0`.
- `rtk npm run build` (tsc + vite): `✓ built`, no errors.
- `node scripts/screens.mjs` against the real repo: exit 0, all 56 tracked screenshots in docs/product-interface/screens rewritten. The script's expected accessible names were updated for A01 and A06.
- Viewed: 10-text-scanning-dark, 09-text-patterns-remove-confirm-dark, 09-text-patterns-light, 03-result-copied-light, 11-text-result-dark, 06-history-clear-confirm light and dark, 12-text-history-light, tablet-ipad-landscape-text-patterns-dark, tablet-ipad-landscape-text-scanning-dark, and public/icon-192.png. One defect was found and fixed: the confirm bar height (see A03).

### Unverified

- No axe rerun. The A01, A05, and A06 names were checked through the screens script assertions and code only.
- A02 and A03 at 200% text were not re-measured. The default-size layout was checked in the screenshots.
- The pressed Light circle was not rendered: the fake camera has no torch.
- Live-region speech, Voice Control, and real-device rendering were not tested.
- The og-image was regenerated but not viewed.
