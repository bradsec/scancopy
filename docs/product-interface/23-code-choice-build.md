# Barcode mode: code type lock and code chooser: build report

Inputs: `20-session.md`, `21-code-choice-brief.md`, `22-code-choice-design.md`.
Git untouched (no branch, commit, stash, or reset).

## 1. Orientation

- Stack: Vite 8 (`^8.4.2`) + vanilla TypeScript (`^7.0.2`), static site
  (GitHub Pages), client-only. Decoding: `barcode-detector` 3.2.5 ponyfill
  over `zxing-wasm` 3.1.8, or native `BarcodeDetector` when it covers all
  13 formats. Tests: `node --test` on Node v22.19.0.
- Rendering: unchanged CSR single page; this is an interactive camera app,
  no SEO surface affected.
- No dependency, CSP (`index.html`, `public/_headers`), or package.json
  change. The screens script uses the already-installed
  `zxing-wasm/writer` at test time only, to generate the QR and Data
  Matrix symbols for the fake camera.

## 2. Design decisions and findings

ID | IMPACT | file:line | problem | fix
---|---|---|---|---
D1 | MED | src/decoder.ts:12 | Design A2 leaves detector strategy open. | `getDetectorFactory()` resolves once; `selectDetector()` (src/main.ts) builds one detector per type on first use and caches it. Ponyfill construction only validates and stores the format list (read in `node_modules/barcode-detector/dist/es/zxing-exported.js:2307-2318`; the wasm module is shared), so a rebuild costs nothing. Confidence HIGH for the ponyfill, LOW for native (not measured). If construction throws, the all-formats detector is used.
D2 | MED | src/main.ts (tick) | A detector that returns formats outside the lock (the fallback in D1, or a native quirk) would break C4, C5, C10. | `tick` also filters results by `formatsFor(codeType)` before counting. Confidence HIGH.
D3 | MED | src/main.ts (strokeOutline) | `strokeOutline` measured `#video`, which is hidden by the time a chooser pick burns the outline; its rect is 0, so the stroke width fell back to 8 video px. | Measure whichever of `#video` and `#frame` is showing; both share the box and `--zoom`. Confidence HIGH.
D4 | LOW | src/main.ts (layoutMarkers) | Design 3.4 asks for a `dur-fast` pressed badge before the pick, but M4 requires the copy inside the tap; a delayed pick would leave the gesture on iPhone Safari. | Badge inverts on `pointerdown` (while pressed); the pick and `copyText` run at once on `click`. Confidence MED.
D5 | LOW | src/main.ts (tick) | Order at Area 1/1 is by distance from the frame centre (design A1: choice 1 is what today's rule would pick), not the guide centre. | As designed. At reduced Area the crop centre is the guide centre.
D6 | LOW | src/code-choice.ts:73 | Badge collision: design says move the later badge to bottom-right, and "if they still overlap, leave them". | The badge stays at the moved position.
F1 | LOW | src/main.ts (tick) | At Area 1/1 the whole video frame counts, including parts cropped off screen by object-fit: cover or by digital zoom (existing behaviour). A code off screen can join the chooser; its badge clamps to the visible edge and its row still works. | Kept for C6 parity. Deferred: decide whether 1/1 should mean "visible view".

## 3. Changes applied (all uncommitted, in the working tree)

- `src/code-type.ts` (new): `CODE_TYPE_KEY = "code-type-v1"`, `all | linear | qr`, `LINEAR_FORMATS`, `ALL_FORMATS`, `formatsFor`, `nextCodeType`, `readCodeType` (missing, unknown, or throwing storage reads as All).
- `src/code-choice.ts` (new, pure): `codesInArea` (centre inside area, merge by rawValue keeping the instance nearest the centre, sort nearest first), `coverTransform` (media to screen pixels through object-fit: cover plus zoom, from the element's on-screen rect), `placeMarkers` (badge on the corner nearest top-left, clamped 24px from the region edge, collision move, 48px minimum code boxes).
- `src/decoder.ts`: `getDetector()` became `getDetectorFactory()`; `pickClosestToCentre` and `pickClosestInArea` removed (replaced by `codesInArea`).
- `src/main.ts`:
  - Type control (`#ctrl-type`): cycles, saves, announces `LIVE_TYPE`, selects the detector, renders the label, name, and `data-locked`, then pauses 1.5 s. Hidden in Text mode.
  - Pill and the 8 s hint follow the lock (design 3.2).
  - `tick` filters by format and by ignored values first, then counts distinct codes: 1 runs the existing flow, 2 or more open the chooser.
  - Chooser: freeze, beep, and vibrate as a single read; rows are `button.row.chooser-row` named `n, format, value` (or the long form over `LONG_VALUE`); focus starts on row 1. Markers are an SVG outline layer plus 48px pointer targets in an `aria-hidden` layer inside the dialog, re-laid on resize. A pick closes without animation, burns one outline, copies inside the click, records History with `listed`, and opens the result sheet. Scan again or Escape plays the exit animation, ignores all listed values for 2 s after the close, focuses Type, and resumes with "Get ready".
  - `ignoredValue` became `ignoredValues[]`; `scanAgain` ignores the picked value plus every listed one (F5).
  - The guards in `resumeScanning`, `showCameraView`, and `suspendCamera` include the chooser, and `announce` routes to `#chooser-live` while it is open.
- `src/strings.ts`: the design section 8 strings, verbatim.
- `index.html`: `#ctrl-type` in the mode row, and `<dialog id="chooser">` with live region, marker layer, sheet, list, and Scan again.
- `src/styles.css`:
  - Type lock inset `cam-accent` edge, including with the focus ring.
  - Chooser: transparent full-viewport dialog and backdrop, sheet sharing the `.sheet[open]` rule, full-bleed list, number badge, pressed badge, SVG outline strokes matching `strokeOutline`.
  - Landscape end side sheet (`max-height: 559px` and `min-width: 600px`, fade only), reduced-motion fades, forced-colors outline and badge edge.
- `tests/code-choice.test.ts` (new, 7 tests): grouping, inside-guide filter, ordering, type to formats, cycle and stored-value fallback (including blocked storage), cover plus zoom mapping, marker clamp and collision. `tests/decoder.test.ts` now runs the same Area assertions against `codesInArea`.
- `scripts/make-test-video.py`: optional `ITEM@Y` arguments, where an item is `ean` or a 0/1 matrix file. With no arguments the output is byte-identical to before (checked with `cmp`).
- `scripts/screens.mjs`:
  - Generates two clips: an EAN-13 above a QR code, and a QR code above a Data Matrix.
  - Adds type-lock and chooser runs with assertions for C1 to C5 and C7 to C10.
  - A `showModal` recorder proves the chooser never opened under a lock.

## 4. Verification

`rtk npm test`:

```
# tests 50
# pass 50
# fail 0
```

`rtk npm run build` (runs `tsc --noEmit` then `vite build`): no type errors, `✓ built in 101ms`.

The Playwright screens run (Chromium headless, fake camera, ponyfill decoder, `reducedMotion: "reduce"`, CSP from `public/_headers` enforced) finished with `exit=0`, wrote 79 screenshots, and reported no problems. CSP violations and console errors fail that run. The new checks it ran:

- Type lock, iPhone 390x844 and iPad 820x1180, light and dark:
  - Default `Type: All` with name, no edge, and the stock pill.
  - Tap: "Get ready", then `Type: Barcode` (name, `data-locked`, stored `linear`) and `Point at a barcode. QR is off.`
  - Tap: `Type: QR` with the live text `Reading QR codes only.`; layout bounds pass.
  - C7 reload keeps QR; Area pill `Line up one QR code in the frame`; the 8 s hint `Only QR codes are read. Tap Type to change.`; Type is hidden in Text mode.
- Chooser, iPhone portrait (light, dark), iPad portrait (light, dark), and iPhone landscape 844x390 (dark):
  - Title, body, and row names `1, EAN-13, 4006381333931` and `2, QR code, https://example.com/p/5012345678900`.
  - Focus is on row 1; 2 outlines and 2 markers; badges inside the visible region and clear of the sheet; nothing focusable in the marker layer; transparent backdrop; empty pill; nothing saved.
  - C9: Tab, Tab reaches Scan again.
  - C1: Enter on row 1 copies the EAN-13 (clipboard read back); History holds only the EAN-13; the chooser closes.
  - F5: after Scan again, nothing is read within 1.9 s.
  - C2: tapping marker 2 reads the QR; History holds only the QR.
  - C3: Escape leaves focus on `ctrl-type`, the pill shows `Get ready`, nothing is saved, and no result opens. The chooser is still closed at 1.7 s, then reopens. Tapping the code box (not the badge) reads the EAN-13.
- C4 (Type QR) reads the QR; C5 (Type Barcode) reads the EAN-13. Each opened only the result modal.
- C7: stored `barcode` reads as `Type: All` and the chooser opens.
- C8: Area 1/4 reads the EAN-13 with no chooser.
- C10: Type QR reads the QR from the QR plus Data Matrix clip with no chooser; Type All lists `1, QR code` and `2, Data Matrix`.
- The existing checks still pass with the Type control in the mode row, including the 320x640 phone guide clearance and the 390x664 browser-chrome case.

New screenshots in `docs/product-interface/screens/`:

- `11-type-lock-{barcode,qr}-{light,dark}.png`
- `11-type-lock-ipad-{barcode,qr}-{light,dark}.png`
- `12-chooser-{light,dark}.png` and `12-chooser-picked-{light,dark}.png`
- `12-chooser-ipad-{light,dark}.png` and `12-chooser-ipad-picked-{light,dark}.png`
- `12-chooser-iphone-landscape-dark.png` and `12-chooser-iphone-landscape-picked-dark.png`

Existing Barcode-mode screenshots were regenerated: the guide band now sits higher because of the Type control.

Visual check of the screenshots: outlines and badges line up with the codes in portrait, tablet, and landscape. In iPhone portrait the QR code sits under the sheet; its badge clamps above the sheet top and its row stays the full path, as designed. In landscape the camera chrome stays visible behind the markers. It is inert; the result sheet shows the same.

Performance: not measured. There is no extra decode pass, and the chooser adds DOM only while open.

## 5. Security and config notes

- No new network requests, headers, cookies, or storage beyond the
  `code-type-v1` localStorage key (values `all`, `linear`, `qr`;
  anything else reads as All).
- Decoded values reach the DOM only through `textContent` and
  `setAttribute("aria-label")`; marker geometry uses CSSOM custom
  properties, which the `style-src 'self'` CSP allows. No inline style
  attributes in markup.

## 6. Deferred items

- F1: at Area 1/1, codes outside the visible view can join the chooser.
  Decide whether 1/1 should count only on-screen codes.
- Design Q1: a frame that decodes only one of two codes gives an instant
  single read (C6 timing kept). Measure on real labels.
- Design Q5: the Type control shortens the guide band in Barcode mode;
  the 320x640 and 390x664 checks pass, but a 375x667 Safari view was not
  shot.

Unverified:

- Native `BarcodeDetector` per-format construction cost and behaviour on
  Android Chrome; headless Chromium here has no native detector, only the
  ponyfill ran (D1 native confidence LOW).
- iPhone Safari clipboard success for a pick inside the click handler
  (M4); Chromium with granted permission only.
- Real touch input on devices: marker taps were driven by Playwright mouse
  clicks; the pressed-badge state on touch, pinch interplay, and Safari
  page zoom over the dialog were not exercised.
- VoiceOver and TalkBack output for the dialog name, description, and row
  names; no axe run (the script checks only that the marker layer holds
  nothing focusable).
- Landscape side sheet on a real phone with safe-area insets (Q4).
- Rotation while the chooser is open: markers re-lay on `resize`, not
  exercised in the script.
- Badge contrast figure (about 9.5:1) is the designer's calculation, not
  measured.
- Forced-colors and 200% text rendering of the chooser not exercised.

## 7. Docs and changelog

- `DESIGN.md`: section 10 additions applied. The changes cover the Layout
  line, the Status pill lock text, the Type control, Number badge, and
  Code chooser components, three Rules, and the replaced Open item.
- `README.md`: the Camera controls gained a Type line, and the pause and
  cooldown sentence now covers Type and the chooser. The Barcode mode
  paragraph now describes the chooser and the type sets, and the test
  description mentions the new tests.
- No CHANGELOG exists; none created.

## Fix round 1

Source: `24-code-choice-review.md`, findings F1 and F2.

### Changes

- F1 (HIGH), `src/main.ts` (tick), `src/code-choice.ts`: new pure
  `visibleMediaArea(view, media, width, height)`. It undoes object-fit:
  cover against the video's on-screen rect, which includes the digital
  `--zoom`, and clips to the camera viewport rect. It is the same
  geometry as `guideCrop`, measured against `#camera` instead of the
  guide. At Area 1/1, `tick` passes that area to `codesInArea`, so the
  chooser and the single-code read both count only codes whose box centre
  is on screen. Ordering uses the visible area's centre, which equals the
  frame centre without zoom. The full frame is still decoded, so a code
  partly on screen still reads. This resolves deferred item F1 in
  section 2 and section 6.
- Test: `tests/code-choice.test.ts` adds one test. A 1280x720 frame shown
  at 390x844 gives a visible area 332.7 media px wide (x 473.6 to 806.4),
  so a centred code plus a code near the left media edge gives one
  candidate (no chooser), and the left code alone gives none. The test
  also checks that 2x zoom halves the visible area and that an empty rect
  returns null.
- F2 (LOW), `README.md`: no change needed. The Type Barcode list at
  `README.md:26` already read "EAN-13, EAN-8, UPC-A, UPC-E, Code 128, ..."
  when checked this round. The finding was probably made against an
  earlier read. In the same paragraph, "At Area 1/1 the whole camera frame
  is scanned" became "At Area 1/1 every code visible in the camera view
  counts", to match F1.
- `DESIGN.md` Layout: the Scan area line now says Barcode at 1/1 accepts
  code centres inside the visible camera view.
- Fixtures: no move needed. Both test clips centre their codes
  horizontally, and every code centre stays on screen at iPhone portrait,
  iPad portrait, and iPhone landscape (landscape shows media rows about
  65 to 655; the lowest code centre is 560).

### Checks

`rtk npm test`:

```
# tests 51
# pass 51
# fail 0
```

`rtk npm run build`: no type errors, `✓ built in 98ms`.

The screens script, run in full, finished with `exit=0` and wrote 79
screenshots, reporting no problems. All chooser and type-lock assertions
(C1 to C5, C7 to C10, F5) still pass.

### Unverified

- No browser run puts a code off screen. F1 is covered by the unit test
  only; neither fake-camera clip places a code outside the view.
- The off-screen filter with a native camera zoom (track `zoom`
  constraint) was not exercised. That path changes the stream itself, so
  the cover geometry still applies, but it was not run here.
- Everything in the section 6 Unverified list still stands.
