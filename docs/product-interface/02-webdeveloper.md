# 02: Web developer (barcoda)

Inputs: 00-brief.md, DESIGN.md, 01-uiuxdesigner.md, existing scaffold.
Interface strings come verbatim from the 01 strings table, in `src/strings.ts`.

## 1. Orientation

- App: single-purpose interactive camera tool, not a content site. Client
  rendering of a static shell is the right fit: no SEO surface beyond the
  title and description, and everything after load depends on camera APIs.
  The HTML ships the full markup skeleton; TypeScript fills strings and
  drives state.
- Stack (from package.json and the lockfile): Vite 8.4.2, TypeScript 7.0.2,
  Node 22.19.0, barcode-detector 3.2.5, zxing-wasm 3.1.8. No UI framework,
  no new runtime dependencies. Output: static `dist/` for Cloudflare Pages.
- Targets: iOS Safari 17+, Android Chrome; desktop webcam secondary.
- Platform features used: `<dialog>` with `showModal()` (native inert
  background, Esc via `cancel`), `getUserMedia`, `requestVideoFrameCallback`
  with an rAF fallback, `navigator.clipboard.writeText`,
  `navigator.permissions.query({name: "camera"})` wrapped in try,
  `navigator.vibrate` where present, torch via `applyConstraints` only when
  `getCapabilities().torch` is true, `history.pushState` for the history panel.

## 2. Findings and design decisions

ID | IMPACT | file:line | problem | fix
---|---|---|---|---
F1 | HIGH | src/decoder.ts:46 | `prepareZXingModule` without `fireImmediately` defers the wasm download to the first `detect()`, so a failed download would never reach the "Scanner didn't load" screen | Pass `fireImmediately: true`; `getDetector()` now rejects on a failed load and the app shows E7
F2 | MED | src/main.ts:446 | After Scan again the code just read is still in frame, so the app re-detected it instantly (observed in the Playwright flow run) | Ignore the previous value for 2 s after Scan again (`RESCAN_COOLDOWN_MS`, src/main.ts:15). Other codes scan at once
F3 | MED | src/styles.css:610 | Design gap: light-mode `surface` and `label-paper` are both #FFFFFF, so the value label has no edge on the result sheet | 1px `divider` border on the label in light mode only. Dark mode unchanged. Designer should confirm
F4 | LOW | src/styles.css:478 | Camera control labels sit on the video with no fill, which fails contrast on bright frames | Each label gets its own small `rgba(0,0,0,0.55)` fill, matching the design's own-fill rule for pill and circles
F5 | LOW | src/history.ts:55 | Spec is silent on repeat scans; scanning one shelf repeatedly would fill the 50-entry list with duplicates | A repeat of the same value and format moves to the top instead of adding a row
F6 | LOW | src/main.ts:14 | Throttling | Detection runs on `requestVideoFrameCallback` (rAF fallback) with at least 160 ms between attempts, and only one decode in flight
F7 | LOW | src/decoder.ts:56 | Several codes in frame | `pickClosestToCentre` picks the code whose bounding-box centre is closest to the frame centre (orchestrator decision)

Confidence: F1 HIGH (read the `prepareZXingModule` overloads in
node_modules/zxing-wasm/dist/es/reader/index.d.ts). F2 HIGH (reproduced, and
the fix was confirmed in the same probe). F3 and F4 MED (visual judgement
from screenshots). F5 to F7 HIGH as implemented.

The rest follows the design without departures: the result sheet min 40vh
and max 85vh, Copy and Scan again in fixed positions with emphasis that
swaps, text-only value rendering, the white label in both modes, a 50-entry
cap, and centre-closest selection.

## 3. Changes applied

No git in this step. Files:

- `index.html`: semantic skeleton (message screen, camera screen, result
  `<dialog>`, history `<dialog>`, live region, inline SVG icon sprite drawn
  on a 24px grid with 2px strokes). `%DOC_TITLE%` and `%META_DESC%` are
  filled at build time. Theme colours now match `bg`. Has `<link rel="icon"
  href="data:,">` to avoid a favicon 404 until an icon exists.
- `src/app-name.ts` (new): `APP_NAME`, the only definition of the name.
- `src/strings.ts` (new): all interface strings, format names, message
  screen copy.
- `src/camera.ts` (new): stream start and stop, error classification
  (denied, no camera, busy, failed), torch, and camera cycling with rear
  cameras first.
- `src/history.ts` (new): localStorage history with a fixed key
  `scan-history-v1` (not tied to the app name), a cap of 50, schema
  validation on read, unavailable-storage detection, and
  "Today/Yesterday/8 Dec" times via `Intl.DateTimeFormat`.
- `src/decoder.ts`: exported types, `fireImmediately` (F1), and
  `pickClosestToCentre` (F7).
- `src/main.ts`: state and flow. Message screens E1 to E7 and F, A2 busy
  state, zero-tap start when permission is already granted, detection loop
  (F6), frozen frame with the detected outline drawn on a canvas, vibration,
  auto-copy and the Copy fallback, live region announcements, history panel
  with tap-to-copy, the clear confirm bar and back-button support, and
  stopping on `visibilitychange` and `pagehide` with resume on return.
- `src/styles.css` (new): DESIGN.md tokens, light and dark themes, safe
  areas, a 480px column from 600px, landscape caps, reduced motion
  (fades only, no scale), and forced-colors borders.
- `vite.config.ts`: a small `transformIndexHtml` plugin that injects the
  title and description from `src/strings.ts`.
- `tsconfig.json`: `allowImportingTsExtensions: true`, so explicit `.ts`
  imports work (this silences Vite 8's native config-loader warning).
- `scripts/screens.mjs` and `scripts/make-test-video.py` (new, not
  shipped): the screenshot harness and an EAN-13 Y4M fixture.
- `README.md`: the description and the screenshot script.

Key rules and how they are met:
- The decoded value is set with `textContent` only. It is never a link and
  never opened.
- "Copied" appears only after `navigator.clipboard.writeText` resolves.
  The copy helper returns false when the API is missing or rejects. There
  is no `execCommand` fallback.
- The app ships no test hooks. The screenshot script injects the
  "prompt" permission state, a rejecting clipboard, a denied camera and the
  seeded history from outside the app.

## 4. Verification

Build (`npm run build` = `tsc --noEmit && vite build`), final run:

```
dist/index.html                           6.56 kB │ gzip:   1.65 kB
dist/assets/zxing_reader-DphUacma.wasm  946.30 kB │ gzip: 415.40 kB
dist/assets/index-CD_idyY9.css           11.80 kB │ gzip:   3.31 kB
dist/assets/zxing_reader-BjSkf-Av.js      0.06 kB │ gzip:   0.08 kB
dist/assets/index-D1isozzg.js            21.93 kB │ gzip:   8.13 kB
dist/assets/ponyfill-D2pS7SjQ.js         44.33 kB │ gzip:  14.98 kB
✓ built in 51ms
```

tsc reported no errors. The wasm is emitted as a hashed asset under
`dist/assets/`. `dist/index.html` has no inline script or style: it has one
module script and one stylesheet link.

Browser checks used Playwright 1.61 (alpha, global install) with Chromium
from `~/.cache/ms-playwright/chromium-1255`, run headless against
`vite preview`. Chromium's fake camera supplied the video: the default test
pattern, or the generated EAN-13 Y4M. Headless Chromium on Linux has no
native `BarcodeDetector`, so these runs exercised the ponyfill and wasm
path. The CSP from `public/_headers` was added to every response. The
script fails on any console error, page error or CSP violation, and it
exited 0.

- Screenshots, 390x844 at DPR 3 with isMobile, hasTouch and an iPhone UA,
  in light and dark (16 files in docs/product-interface/screens/):
  01-start, 02-scanning, 03-result-copied, 04-result-not-copied (the
  auto-copy was rejected, so the Copy button is primary),
  05-result-copy-failed (Copy was tapped and rejected again), 06-history,
  07-history-empty, 08-permission-denied (shows the iPhone help line).
  I reviewed all 16 and fixed the defects found: the stale pill over the
  frozen frame, "0 scans" on the empty history, a hyphen break in history
  rows, a muted start body, and the test fixture's scale.
- In the 03 runs, the clipboard read back `4006381333931`, which shows the
  auto-copy wrote the decoded value.
- Flow probe (separate script, not kept):
  - Start, then detect: focus went to Scan again.
  - Esc closed the sheet: focus went to the "Scanner" h1, and the
    cooldown held off a re-detect.
  - Scan again resumed scanning without a new `getUserMedia` call.
  - The live region read "EAN-13 scanned: 4006381333931. Copied to
    clipboard."
  - History opened with focus on its h2. Tapping a row copied it and the
    row showed "Copied".
  - Clear all showed "Clear 1 scan? This can't be undone." with focus on
    Cancel. Clear emptied storage and showed the empty state.
  - Browser back closed the panel, and focus returned to the History
    control.
  - No page errors.
- Return visit: with permission granted, the camera started and decoded
  with 0 taps.
- Large viewports: at 1280x800 and 844x390 landscape (dark), the 480px
  column and the sheet rendered correctly.
- Performance: not measured. Bundle sizes are the figures above. The wasm
  (415 kB gzip) is fetched on boot only when native `BarcodeDetector` is
  missing.
- No unit tests: the project has no test runner, and the brief did not ask
  for one. The flow probe above stands in for component tests.

## 5. Security and config notes for the human

- `public/_headers` is unchanged, and the app runs under it: no CSP
  violations in the runs. `script-src 'self' 'wasm-unsafe-eval'` is needed
  for wasm compilation. `style-src 'self'` holds because the app sets no
  inline styles: canvas drawing and class toggles only.
- `vite dev` injects `<style>` tags. The CSP applies only on Cloudflare
  Pages, not in dev.
- The zxing glue code still contains a jsDelivr default URL. `locateFile`
  overrides it, and `connect-src 'self'` would block it anyway. Runs
  fetched only the local `/assets/zxing_reader-*.wasm`.
- Set `NODE_VERSION=22` on Pages (already in the README). No secrets or env
  vars are needed.

## 6. Deferred items

- App icon and favicon: TBD (graphic designer). An empty data: icon
  prevents the 404 for now.
- There is no `<noscript>` message. Without JavaScript the page shows only
  the wordmark area. The 01 strings table has no copy for this.
- Designer to confirm F3 (light-mode label edge) and F4 (fills behind
  control labels).
- Permission recovery wording (E1_IOS, E1_ANDROID) still needs checking on
  current devices (DESIGN.md open item).

Unverified: real iPhone and Android cameras, clipboard behaviour, torch,
vibration and camera switching cannot be tested here (no device; headless
Chromium has a single fake camera without torch), so S1, S2, S4 to S6,
S11 and S12 are verified only in desktop Chromium emulation. Also
unverified:
- iOS Safari's rejection of auto-copy without a gesture, and success of
  the Copy-button write.
- `permissions.query({name: "camera"})` on iOS 17, which the zero-tap
  return visit depends on. The fallback is the one-tap Start screen.
- The native `BarcodeDetector` path on Android, including
  `getSupportedFormats` and corner points.
- Stop and resume on `visibilitychange` and `pagehide` (S13). This is
  implemented but was not triggered in the runs.
- The E2 to E7 and F screens other than E1. E1 was rendered, the others
  were not.
- History "Close" when opened from a message screen.
- The D2 storage-blocked notice.
- `requestVideoFrameCallback` behaviour on iOS.
- VoiceOver and TalkBack reading.
- 200% text zoom and forced colors.
- WebKit rendering: all screenshots are Chromium with an iPhone UA, not
  Safari.
- Real network and load performance, and Core Web Vitals (not measured).

## 7. Docs and changelog

- README.md: the description now matches the built app (it said "scaffold
  ... will follow"). Added the `scripts/screens.mjs` usage line.
- There is no CHANGELOG in the project, so none was created.

## Fix round 1

Inputs: 03-changereviewer.md (F1 to F4) and 04-accessibilityauditor.md (A01 to A05). Every finding was applied. None conflicts with DESIGN.md. Where a fix departs from the 01 strings table or the 01 focus notes, the row says so.

| ID | Result | Change |
|---|---|---|
| F1 | Applied | `src/decoder.ts:31`: native `BarcodeDetector` is used only when `getSupportedFormats()` covers all 13 formats. Any shortfall sends every format to the ponyfill (coordinator decision). |
| F2 | Applied | `src/camera.ts:39,63,96`: every `start()` and `stop()` bumps a generation counter. A start that resolves after a newer start or a stop releases its own stream and returns `false`. `src/main.ts`: switch taps are ignored while a switch or start runs (`switching`, line 83). Hiding the page during a pending start or switch now stops it and resumes on return. Before, a start that finished while the page was hidden could leave the camera running. |
| F3 | Applied | `src/history.ts:33`: stored entries whose `time` is not a valid Date are dropped when read. |
| F4 | Applied | `src/history.ts:66`: `clear()` returns `false` and keeps the list when `removeItem` throws. `src/main.ts`: the confirm bar then shows and announces "Couldn't clear history. Try again." Clear stays in place to retry. This string is new (`CLEAR_FAILED`) and not in the 01 table, so it needs designer sign-off. |
| A01 | Applied | `index.html`: each dialog has its own `role="status"` region (`#result-live`, `#history-live`). `announce()` (`src/main.ts:102`) writes to the region of the open dialog, or to the page region when no dialog is open. |
| A02 | Applied | The result value is a read-only `<textarea>`, labelled by the sheet heading ("Scanned EAN-13"). JS sizes it to its content (`fitToContent`, `src/main.ts:116`, using CSSOM so the CSP still holds). The look is unchanged: same label tokens and a 40vh cap. When a Copy tap fails, the value gets focus and is fully selected (`src/main.ts:489`). |
| A03 | Applied | When a history row fails to copy, a read-only full-value field appears under the row, focused and selected (`src/main.ts:615`). It is removed on the next row tap or when the list re-renders. Its label "Value to copy" is new (`HISTORY_ROW_FALLBACK_LABEL`) and needs designer sign-off. |
| A04 | Applied | The torch button's accessible name now follows the visible label, "Light" or "Light on" (`src/main.ts:282`), with `aria-pressed` kept. The 01 table's `CTRL_LIGHT_ARIA` "Flashlight" is removed. That string is in the 01 strings table, not in DESIGN.md, and it failed SC 2.5.3. |
| A05 | Applied | Removed the `[tabindex="-1"]:focus { outline: none }` rule. Focused headings now show the design's focus ring when the browser's `:focus-visible` heuristic applies (keyboard use). Camera start and Scan again now focus the History control instead of the hidden "Scanner" h1 (`src/main.ts:272,501`), and the live region still says "Camera on. Point at a barcode." This departs from the 01 focus-management notes, not from DESIGN.md. The first page load no longer moves focus to the start headline (`src/main.ts:744`), so no ring shows on load. |

### Verification

`npm run build`, final run:

```
dist/index.html                           6.91 kB │ gzip:   1.72 kB
dist/assets/zxing_reader-DphUacma.wasm  946.30 kB │ gzip: 415.40 kB
dist/assets/index-CAuaZj_3.css           12.04 kB │ gzip:   3.34 kB
dist/assets/zxing_reader-BjSkf-Av.js      0.06 kB │ gzip:   0.08 kB
dist/assets/index-BgZaWehH.js            23.27 kB │ gzip:   8.56 kB
dist/assets/ponyfill-D2pS7SjQ.js         44.33 kB │ gzip:  14.98 kB
✓ built in 74ms
```

`tsc --noEmit` reported no errors.

A targeted Playwright probe ran headless Chromium against `vite preview`. It injected its own stubs from outside the app: a fake native detector, delayed `getUserMedia`, two fake cameras, a throwing `removeItem`, and a rejecting clipboard. The probe script was not kept. Observed output:

```
F1 partial->ponyfill         {"native":false,"value":"4006381333931"}
F1 full->native              13
F2 live tracks after switches 1
F2 errors                    []
F3 rows / errors             [1,[]]
F4 confirm text/rows/live    ["Couldn't clear history. Try again.",1,"Couldn't clear history. Try again."]
A04 light aria-label         "Light"
A01 result-live              "EAN-13 scanned: 4006381333931. Not copied. Use the Copy button."
A02 focus/selection          ["result-value",0,13,"4006381333931"]
A01 after copy               "Couldn't copy. Select the text and copy it."
A05 focus after scan again   "ctrl-history"
A03 fallback                 ["value-label history-copy-fallback","Value to copy",true,"4006381333931"]
A01 history-live             "Couldn't copy."
errors                       []
```

Screenshot regeneration: `node scripts/screens.mjs` exited 0 and wrote 16 files, with no console errors or CSP violations.
- Changed: `05-result-copy-failed-light.png` and `-dark.png` now show the value selected inside a focus ring (A02).
- No visible change, re-checked:
  - `03-result-copied-dark`
  - `08-permission-denied-light`
  - `01-start-light`
  - `02-scanning-dark`

  `04-result-not-copied` uses the same textarea and was not opened this round.

  The textarea renders the same as the old label. Focus moves after a pointer tap show no ring. In 02, I checked the History control crop for a ring and found none.
- Not captured as a deliverable screenshot: the history copy-fallback field. I reviewed it in a probe capture, where it first rendered at the textarea's default width. I fixed that in `src/styles.css` (`.history-copy-fallback` width) before the final build.

Unverified in this round:
- iOS Safari treatment of a programmatically selected read-only textarea, and whether the keyboard stays hidden.
- VoiceOver and TalkBack reading of the per-dialog status regions (A01 is structurally fixed, but speech was not observed).
- The F2 hidden-page paths. They are implemented but no real `visibilitychange` was triggered.
- The native detector path on real Android hardware.

## Fix round 2

N1 (03-changereviewer.md, re-review): applied.

Cause: when the page became visible again, the visibility handler cleared `resumeOnReturn` and called `startCamera()`. While a start was still pending, `starting` made that call return early. The stale start then settled as `false` with no resume request left, so the camera stayed off.

Fix (`src/main.ts:342`, `resumePending()`): the handler no longer starts the camera directly. A resume request is consumed only when the page is visible and no start or switch is in flight. Otherwise it stays set. The settle paths of a superseded start or switch (Camera returns `false` or `0`) call `resumePending()` again, so exactly one restart follows the last hide/show.

Verification:
- `npm run build` passed, with `tsc` clean:

  ```
  dist/assets/index-BYrPWnEs.js            23.31 kB │ gzip:   8.59 kB
  ✓ built in 56ms
  ```

- Playwright probe (not kept), headless Chromium on `vite preview`. The probe stubbed `getUserMedia` with a 600 ms delay and a full-format native detector returning no codes. It overrode `document.hidden` and dispatched `visibilitychange` at set times. It then asserted exactly one live track, the camera view shown, a stream on the video, detection running, and no page errors:

  ```
  PASS hide+show during pending start
  PASS hide, show, hide, show during pending
  PASS hide during pending, show after it settles
  PASS hide+show during resumed pending start
  ```

Unverified: the probe was not run against the pre-fix build. Real `visibilitychange` timing on iOS and Android was not observed.

## Fix round 3: scan beep

Barcode detection plays a 100 ms, 2.7 kHz Web Audio tone alongside vibration.
The first pointer or key gesture unlocks audio. If audio is unavailable, scanning and clipboard copy proceed silently.
Camera Switch is unchanged (user confirmed it works on iPhone).

## Tablet and landscape

The camera fills the viewport at every size. Start and message content, the result sheet, and history panel use a centered 480px phone cap and 420px tablet cap; tablet camera controls use 320px. The installed app permits rotation. The result sheet caps its height at 85dvh and keeps the value scrollable so actions remain reachable in short landscape viewports. The video and frozen canvas share `object-fit: cover`; the detection outline remains in source-frame coordinates, so both crop and scale together. Resizing the result remeasures its value field. iPadOS with a Mac user agent and multiple touch points already receives iOS permission guidance. Hover styles apply only when hover is available.

## Design pass: iPad standalone

Reading this as: a camera-first scanner for quick iPad and iPhone use, restrained and practical, keeping its shelf-label identity. The camera and value label remain the signature elements. All five screens operate within one light/dark system.

The observed clipping has two linked causes. `black-translucent` permits the status bar to cover web content, while viewport-height app and dialog boxes can extend beyond the available standalone webview. The top inset may be zero when the status bar has already reduced that webview. The status bar now uses `default`, which Apple documents as placing web content below it. The app and History dialog attach to available viewport edges; top padding still accommodates a nonzero inset. `html` and `body` cannot scroll. These changes need real iPad confirmation because Chromium does not emulate iPadOS standalone chrome.

| ID | Severity | Location | Problem | Proposed fix | Confidence |
|---|---|---|---|---|---|
| A01 | CRITICAL | `index.html:15`, `src/styles.css:164`, `src/styles.css:653`; iPad scan and History screenshots | Top pill and History heading meet or cross opaque status chrome. | Use below-bar style and fixed viewport shell and panel. | HIGH: device screenshots and source geometry. |
| A02 | HIGH | `src/styles.css:115`, `src/main.ts:714`; iPad History screenshot | Pointer tap leaves a heavy focus outline on the programmatically focused heading. | Keep focus, gate visible rings on last keyboard input. | HIGH: device screenshot and focus call. |
| A03 | MEDIUM | `src/styles.css:411`, `src/styles.css:428`; iPad scan screenshot | Hidden Light leaves empty grid slot, so two controls sit off center. | Center visible controls as one group. | HIGH: device screenshot and layout source. |
| A04 | MEDIUM | `src/styles.css:565`; result sheet on iPad portrait | Minimum 40vh height leaves unused space above actions. | Let content set height; retain short-screen maximum. | HIGH: source rule and rendered capture. |
| A05 | MEDIUM | `src/styles.css:753`; History empty on iPad | Vertically centered empty text amplifies the unused tablet height. | Place empty explanation below heading with scale spacing. | HIGH: device screenshot and rendered capture. |
| A06 | LOW | `src/styles.css:814`; tablet message, result, History and camera bar | The 480px phone cap makes tablet actions and panel rows broad. | Use 420px reading surfaces and a 320px camera bar on wide screens. | MED: rendered captures; preference within locked system. |

Roadmap: A01 fixed shell and bar style, S, low risk; A02 input modality class, S, low risk; A03 visible flex group, S, low risk; A04 remove minimum height, S, low risk; A05 top-align empty text, S, low risk; A06 narrow wide-screen caps, S, low risk. No palette, type, icon, radius, flow, or copy change. The system font is a deliberate offline choice, not an unconsidered default.

Nielsen heuristic scores, 0 to 4, from source and Chromium captures:

| Heuristic | Score | Evidence |
|---|---:|---|
| System status | 4 | The pill, copied status, and history count report state. |
| Match to real world | 4 | The result uses the printed barcode value as its label. |
| User control | 4 | Scan again, Back to scanning, and cancel clear remain available. |
| Consistency | 4 | One yellow action color and the same action row pattern recur. |
| Error prevention | 3 | Clear requires confirmation; the camera permission path remains platform dependent. |
| Recognition | 4 | Controls carry visible labels and history rows show format and time. |
| Flexibility | 3 | History supports repeat copying; no shortcut was verified. |
| Minimalist design | 4 | The camera screen keeps only status, guide, and relevant controls. |
| Error recovery | 3 | Clipboard and permission failures show next steps; hardware recovery is unverified. |
| Help | 3 | Camera hints and permission guidance exist; device wording is unverified. |

Hardware and VoiceOver behavior remain unverified.

Verification: `rtk npm run build` exited 0. `scripts/screens.mjs` captured 31 screens in Chromium and reported no problems with layout, document scroll, CSP, clipboard, focus modality, or one, two, and three camera controls. Its standalone case uses a shorter viewport and a served CSS file with a 32px top inset. Screenshots were reviewed for scanning, result, History, start, and landscape, including 320px width. No Lighthouse run or real iPad retest. The requested full content-shape and quantity stress harness was not run.

Sources accessed 2026-12-10: [Apple Safari HTML Reference, Supported Meta Tags, iOS web app scope](https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariHTMLRef/Articles/MetaTags.html); [W3C, Understanding WCAG 2.2 SC 2.4.13 Focus Appearance](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance). The W3C page supports preserving a visible keyboard focus indicator, not suppressing pointer focus globally.

The History header uses the title type scale, row-aligned padding, a quieter count, and a surface divider with existing theme tokens.
