# Read mode pure logic build: T1 to T3

## Spec read and assumptions

Building: printed text structure, nutrition validation and speech units for Read mode; done means the public pure functions pass their tests and the project builds.

- Assumption: one `structurePage` call returns part 1. The later document assembly task assigns part numbers for added captures.
- Assumption: `parseNutrition` returns `null` when it cannot find both printed column headers or any values in either column. The caller sets `tableLayoutFailed` and keeps plain OCR text.
- Assumption: confirmed means the printed value passes available checks, not that OCR transcription is certain. No value is repaired or inferred.

## Spec coverage

| Requirement | Files | Test |
|---|---|---|
| T1 paragraphs, headings, steps, source boxes, uncertainty, column order | `src/read-structure.ts:26` | `tests/read-structure.test.ts:12`, `:18`, `:28`, `:40` |
| T2 detection, printed columns, serving fields, raw cells, confidence, grammar, ratio, hierarchy, fallback | `src/nutrition.ts:12`, `:41` | `tests/nutrition.test.ts:20`, `:25`, `:36`, `:49`, `:55`, `:66`, `:71` |
| T3 sentence units, printed steps, table rows, expanded units, unclear states | `src/read-sentences.ts:32` | `tests/read-sentences.test.ts:6`, `:11`, `:23` |

## Design decisions

- HIGH: `src/read-structure.ts:1` mirrors the nested block, paragraph, line, word and box fields in local `tesseract.js` 7.0.0 types at `node_modules/tesseract.js/src/index.d.ts:148-212`.
- HIGH: `src/nutrition.ts:41` uses word box positions, preserves OCR words, and requires both columns and serving size before confirmation.
- MED: `src/nutrition.ts:70` uses the architecture's provisional tolerance of 10% or one last printed digit. Real-photo accuracy remains unmeasured.
- HIGH: `src/read-sentences.ts:32` uses one unit per sentence or table row, with source part and block indices for later highlighting.
- HIGH: no dependency added. Existing TypeScript, Node test runner and OCR shapes suffice.

## Verification evidence

- `rtk npm test`, final run, exit 0:

```text
1..65
# tests 65
# suites 0
# pass 65
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

- `rtk npm run build`, final run, exit 0:

```text
> tsc --noEmit && vite build
✓ 46 modules transformed.
✓ built in 92ms
```

- Public entry points exercised directly by `rtk node --test` through the three new test files. Invalid layout, corrupt values, low confidence, missing values, hierarchy failures, empty text and unclear speech are covered.
- `rtk git status --short` lists only the seven new task files. No pre-existing changes were present.

## Self-review and scope

- MED | `src/nutrition.ts:84` | A subordinate nutrient could appear confirmed when its parent failed validation | Require confirmed parent; added failing test, then fixed.
- LOW | `src/read-sentences.ts:36` | Sentence index used a repeated scan | Use a per-block counter.
- Out of scope: camera capture, OCR worker changes, UI, storage, release calibration and device testing. T4 to T15 own those paths.
- Docs and changelog: this handoff only; no user-visible behavior ships from these pure modules yet.
- Note for lead: `src/read-sentences.ts` contains the required speech phrases because this task may edit only its six owned source and test files. Move those phrases to `src/strings.ts` during UI integration to satisfy the session string rule.

## Unverified

- Real-photo nutrition accuracy, including internally consistent OCR errors, needs the planned 20+ photo gate.
- iPhone and Android behavior cannot be verified in this environment.
- No app UI or OCR worker calls these modules yet, so no photographed page can be tested through the app.

# T4-T6: saved reads, page OCR, still capture and lead notes

## Spec read and assumptions

Building: saved Read text, two-pass page OCR, high-resolution still capture and guide cropping for people reading small print; done means their module entry points pass tests and the project builds.

- Assumption: a preview with a different aspect ratio shows the centre crop of the still. Confidence MED: this is the usual mapping, but device output is unmeasured.
- Assumption: Read history stores marked word text and state without source boxes. Reloaded words have zero boxes because saved reads have no photo overlay. Confidence HIGH: the design excludes saved photos and overlay boxes.
- Git remains with the lead. No branch or commit was created, and the lead's untracked T1-T3 files were preserved.

## Spec coverage

| Requirement | Files | Test |
|---|---|---|
| T4 save on demand, 20-entry cap, 32 KB block truncation, text export, corrupt storage and write failures | `src/read-history.ts` | `tests/read-history.test.ts` |
| T5 PSM 3 page, PSM 4 table with rectangle, PSM 6 Text, serialized worker calls and failure recovery | `src/ocr.ts` | `tests/read-ocr.test.ts` |
| T6 Read stream profile, `takePhoto` and 3 s frame fallback, generation guard | `src/camera.ts` | `tests/read-camera.test.ts` |
| T6 visible guide mapping, aspect ratio mapping and 2600 px downscale | `src/read-crop.ts` | `tests/read-crop.test.ts` |
| N1 common Australian quantity headings and N2 printed nutrient variants | `src/nutrition.ts` | `tests/nutrition.test.ts` |

## Design decisions and review

- HIGH | `src/read-history.ts` reuses `getStorage()` and the T1 document types; each persisted entry omits photos and boxes, and failed writes leave entries unchanged.
- HIGH | `src/ocr.ts` keeps one worker and sets PSM on every read; local `tesseract.js` 7.0.0 source at `node_modules/tesseract.js/src/createWorker.js:160-176` and `src/worker-script/index.js:341-365` confirms argument forwarding.
- HIGH | `src/camera.ts` keeps the scan default at 1280x720; Read asks for 1920x1080, uses higher advertised capability, and retries only an `OverconstrainedError` at scan resolution.
- MED | `src/read-crop.ts` reuses `visibleMediaArea()` and maps the preview into a centred still crop. A real device must confirm this geometry.
- HIGH | N1/N2 widen only the recognised headings and nutrient names. Existing numeric validation and fallback remain in place.
- Review fix | `src/read-crop.ts` clips the guide to the video element before mapping; a guide outside the visible video now returns `null`.
- Review fix | `src/camera.ts` no longer retries a permission denial and keeps the stream when capability lookup fails.
- Review fix | `src/read-history.ts` preserves unclear word markers and recalculates uncertainty counts after truncation.
- No new dependency, user-facing string, or configuration was added.

## Verification evidence

- `rtk npm test`, exit 0:

```text
1..89
# tests 89
# suites 0
# pass 89
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

- `rtk npm run build`, exit 0:

```text
> tsc --noEmit && vite build
✓ 46 modules transformed.
✓ built in 91ms
```

- Actual `tesseract.js` 7.0.0 worker probe used local traineddata, `setParameters({ tessedit_pageseg_mode: "4", preserve_interword_spaces: "1" })`, and `recognize(..., { rectangle }, { text: false, blocks: true })`:

```text
{"version":"7.0.0","blocks":true,"rectangle":true,"psm":"4"}
```

- Direct entry-point tests cover saved text and storage errors, worker call order, camera success and fallback, stale starts, and crop edge cases. `rtk git diff --check` exited 0.

## Out of scope and adjacent notes

- T7-T15 own Read UI, browser flow, offline release gate and device calibration. No app UI calls T4-T6 yet.
- N3 remains for the lead's T7-T12 integration: speech phrases in `src/read-sentences.ts` should move to `src/strings.ts`.
- T4 plain-text markers `(unclear)` and `not read` also need moving to `src/strings.ts` during integration; this task's file ownership excludes it.
- T14 should use existing `formatScanTime()` when it renders saved Read timestamps; T4 stores raw timestamps only.
- Docs and changelog: this handoff section only; no user-visible app change ships until integration.

## Unverified

- Real iPhone and Android `ImageCapture` resolution, latency, zoom and preview-to-still geometry.
- Browser UI flow, photo decode fallback without `createImageBitmap`, and real localStorage quota behaviour. These require T7 integration and device checks.

# T7: Read camera, processing and failure shell

## Spec read and assumptions

Building: manual Read photo capture for people reading printed text; done means a photographed page reaches text, cancellation returns to camera, and failures offer recovery.

- Assumption: T7 shows one plain-text result and Done. T8 replaces this with the full reader.
- Assumption: a blank OCR result needs Retake; a recognition error can retry the retained crop.
- Git remains with the lead. No branch, commit, stash, reset or push was used. The lead's modified plan and untracked traineddata were left untouched.

## Spec coverage

| Requirement | Files | Test |
|---|---|---|
| Remove nutrition parser, block and table OCR pass | `src/nutrition.ts`, `src/read-structure.ts`, `src/read-history.ts`, `src/read-sentences.ts`, `src/ocr.ts` | `tests/read-history.test.ts`, `tests/read-sentences.test.ts`, `tests/read-ocr.test.ts`; `tests/nutrition.test.ts` removed |
| Read mode, persisted selection, shutter and hidden Area and Type | `index.html`, `src/main.ts`, `src/styles.css`, `src/strings.ts` | `scripts/screens.mjs` Read mode assertions |
| Manual still capture, guide crop, page OCR, structure and plain-text result | `src/main.ts`, `scripts/make-read-video.py` | `scripts/screens.mjs` fake printed page |
| Processing, cancel, blank failure, Retake and recognition-error retry | `src/main.ts`, `index.html` | `scripts/screens.mjs` cancel and blank-frame checks; `tests/read-ocr.test.ts` worker error |
| Barcode and Text remain usable | `src/main.ts` | `scripts/screens.mjs` mode switch and existing browser checks |

## Design decisions and self-review

- HIGH | `src/main.ts` reuses `Camera.capturePhoto`, `readGuideCrop`, `cropReadStill`, `TextReader.readPage`, `structurePage` and `readText`; no dependency was added.
- HIGH | Read skips barcode detector loading and requests the existing camera Read profile.
- HIGH | Cancellation increments a token and drops the still; stale OCR completion cannot open a result.
- HIGH | A blob photo uses `createImageBitmap` when available and `Image.decode` otherwise.
- MED | The preview freezes behind processing and failure sheets; real photo mapping still needs device checks.
- Review fix | In-flight cancellation and mode switching now release the busy state without allowing stale jobs to change it.
- Review fix | Guide corners have a dark shadow so they remain visible on white paper.
- Out of scope: T8 reader controls, Add more, live quality hints, speech, offline caching and saved Read history.

## Verification evidence

- `rtk npm test`, exit 0:

```text
1..80
# tests 80
# suites 0
# pass 80
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

- `rtk npm run build`, exit 0: `> tsc --noEmit && vite build`; `✓ 49 modules transformed.`; `✓ built in 94ms`.
- `rtk git diff --check`, exit 0, no output.
- `rtk proxy env PLAYWRIGHT_MODULE=/home/mark/.npm/_npx/420ff84f11983ee5/node_modules/playwright/index.mjs node scripts/screens.mjs`, exit 0: `Screens: passed, including Read capture, cancel, blank failure, and Barcode/Text checks`.
- Read camera, result and failure screenshots were generated in light and dark themes. The fake page yielded `Read every word.` and `1. Open the pack.` in the result element.
- README now describes Read capture and recovery. No changelog exists or was created.

## Unverified

- Real iPhone and Android still capture, crop geometry, zoom, latency and screen-reader behaviour need device checks.
- OCR on actual labels needs the planned photo gate; the browser clip is a flat printed page.
- The recognition-error Retry control was not forced through a browser failure; `tests/read-ocr.test.ts` covers worker recovery, and the UI handler remains unverified.

## T8

Building: a full-screen Read reader for people reading small print; done means structured text, five sizes and Copy work after capture.

- Assumption: T8 shows text blocks only. Tables, photo checks, speech, Save, Share and Add more remain later tasks.
- Git remains with the lead. No branch, commit, stash, reset or push was used.

| Requirement | Files | Test |
|---|---|---|
| Full-screen semantic headings, paragraphs and printed-number lists | `index.html`, `src/main.ts`, `src/styles.css` | `scripts/screens.mjs` Read capture and semantic element checks |
| Unclear markers and closing safety note | `src/main.ts`, `src/styles.css`, `src/strings.ts` | Source review; actual uncertain OCR words remain unverified in browser |
| Five remembered sizes, 24px default and 320px reflow | `src/main.ts`, `src/styles.css` | `scripts/screens.mjs` default, bounds, storage and width checks |
| Copy success and manual selection on failure | `src/main.ts`, `src/strings.ts` | `scripts/screens.mjs` clipboard write, readback and forced rejection |
| Speech and export phrases centralized | `src/read-sentences.ts`, `src/read-history.ts`, `src/strings.ts` | `rtk npm test` existing sentence and history tests |
| Barcode, Text and chooser unchanged | `src/main.ts` | `scripts/screens.mjs` existing flows |

- HIGH | `src/main.ts` reuses `structurePage`, `readText` and `copyText`; no dependency was added.
- HIGH | The reader uses text nodes and `textContent` for OCR output, with a dashed underline and hidden label for unclear words.
- MED | The size change anchors the first block below the scroll top; long blocks can leave no fully visible anchor.
- Review fix | The manual-copy textarea now has an accessible label and hides after a later successful Copy.
- Out of scope: nutrition tables, Read aloud, Save, Share, Photo, Add more and real-device calibration.

Checks on the final code:

```text
rtk npm test
1..80
# tests 80
# suites 0
# pass 80
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

```text
rtk npm run build
> tsc --noEmit && vite build
✓ 49 modules transformed.
✓ built in 108ms
```

```text
rtk proxy env PLAYWRIGHT_MODULE=/home/mark/.npm/_npx/420ff84f11983ee5/node_modules/playwright/index.mjs node scripts/screens.mjs
Screens: passed, including Read capture, cancel, blank failure, and Barcode/Text checks
```

- README describes the reader, size controls and Copy fallback. DESIGN describes its layout and sizing. No changelog exists.

### Unverified

- Real iPhone and Android layout, camera restart, OCR quality and screen-reader speech need device checks.
- The `<script>` browser assertion covers literal DOM text, not an OCR frame containing that sequence.
- Browser OCR did not produce uncertain words, so the visual marker was reviewed in source only.

## T12

Building: Read aloud for Read mode users, done means sentence playback, controls, highlighting and stop rules work in the reader.

- Assumption: T12 covers the current text reader. Photo, Add more and table rendering belong to later tasks.
- Git remains with the lead. No branch, commit, stash, reset or push was used.

| Requirement | Files | Test |
|---|---|---|
| One utterance per sentence, preferred English voice, Pause, Resume and Stop | `src/speech.ts`, `src/main.ts` | `tests/speech.test.ts`, `scripts/screens.mjs` |
| Current sentence highlight and reduced-motion scroll | `src/main.ts`, `src/read-sentences.ts`, `src/styles.css` | `tests/read-sentences.test.ts`, `scripts/screens.mjs` |
| Stop on Done, reader close and hidden page | `src/main.ts`, `src/speech.ts` | `tests/speech.test.ts`, `scripts/screens.mjs` Done path |
| Missing synthesis, no voices and utterance errors | `src/main.ts`, `src/speech.ts`, `src/strings.ts` | `tests/speech.test.ts` for no voices and errors; source review for missing synthesis |

- HIGH | `speechUnits` supplies playback order; exported `sentences` supplies the matching reader spans.
- HIGH | `ReadSpeech` owns playback state and accepts a fake engine for tests.
- MED | Browser playback uses a mock. Device voice timing and pause behavior need real-device checks.
- Review fix | Splitting after adding an unclear suffix merged two spoken sentences. Shared source-text chunks now keep speech and highlights aligned.
- No dependency was added.
- Out of scope: Photo, Add more, table rendering, speech speed and voice selection controls.

Checks on the final code:

```text
rtk npm test
1..87
# tests 87
# suites 0
# pass 87
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

```text
rtk npm run build
> tsc --noEmit && vite build
✓ 51 modules transformed.
✓ built in 103ms
```

```text
rtk proxy env PLAYWRIGHT_MODULE=/home/mark/.npm/_npx/420ff84f11983ee5/node_modules/playwright/index.mjs node scripts/screens.mjs
Screens: passed, including Read capture, cancel, blank failure, and Barcode/Text checks
```

- README describes sentence playback and controls. No changelog exists.
- The first screen run failed on an incorrect test expectation about OCR sentence order; the final run passed.

### Unverified

- Actual audio, iPhone and Android voice behavior, VoiceOver overlap and ignored pause require device checks.
- Missing `speechSynthesis` control hiding was reviewed in source but not exercised in a browser test.

# Review fixes (35)

## Spec read and assumptions

Building: fixes for review findings F1 to F9 in 35-read-review.md for Read mode users. Done means each finding is fixed or answered with evidence, and tests, build and screens pass.

- F3: excluding the Read sheets from `resumeOnReturn` leaves the camera stopped after a hide during processing or failure. Assumption: Cancel and Retake restart the camera when it is not running (`returnToLiveCamera`), as Done already does.
- F6: wait 1000 ms at most for `voiceschanged`, once per tap, only when the voice list is empty and the engine can report changes.
- F8: `unclearWords` stays and is derived from marked words; a stored value is ignored on load and recounted.

## Spec coverage

| Finding | Change | Test |
|---|---|---|
| F1 Escape on failure sheet | src/main.ts: `cancel` handler on `#read-failure` runs Retake | screens: Escape on the failure sheet returns to live, unfrozen video and focuses the shutter |
| F2 Cancel during decode | src/main.ts: token check after the decode, before the freeze | None (browser timing; traced) |
| F3 Hide during a Read sheet | src/main.ts: `readSheetOpen()` in `suspendCamera` and the `showCameraView` guard; Cancel and Retake use `returnToLiveCamera` | None (needs page hide during OCR; traced) |
| F4 Restart on every mode change | src/main.ts: `setMode` restarts only when crossing into or out of Read; `startCamera` restarts once when the profile changed while the start was pending | screens: Barcode while Done's Read restart is pending settles on the 1280 scan request; Barcode to Text makes no new camera request |
| F5 Restored Read mode never loads OCR | src/main.ts: `resumeScanning` Read branch calls `ensureOcr()` when idle | Covered by existing screens Read flow; no unit test (DOM) |
| F6 Late voices | src/speech.ts: bounded wait for voice changes; src/main.ts: engine subscribes to `voiceschanged` | tests/speech.test.ts: late voices speak, timeout reports unavailable, stop during the wait stays idle |
| F7 Light theme sentence cue | src/styles.css: current sentence underline uses `--accent-edge` | Screens render; contrast from 40-yellow-palette.md tokens |
| F8 Nutrition fields | src/read-structure.ts: `buildReadDocument` derives `unclearWords`; `unclearCells` and `tableLayoutFailed` removed from type, history validation and main | tests/read-structure.test.ts, tests/read-history.test.ts: count across blocks and steps; saved reads without nutrition fields load and recount |
| F9 Retry focus | src/main.ts: Retry focuses `#read-stage` | None (focus only; matches first pass) |

## Design decisions

- Reused the existing `starting` guard and `camera.start` generation: a pending start compares its profile with the current mode when it settles, so no new state is needed for F4.
- `readSheetOpen()` and `returnToLiveCamera()` are the only new helpers in main.ts; both have more than one caller.
- `buildReadDocument` is the one place `unclearWords` is computed; history load and truncation call it.
- The voice wait is optional on `SpeechEngine` (`onVoicesChanged`); engines without it keep the old immediate "unavailable".

## Self-review

- R1 | LOW | src/speech.ts | a synchronous `voiceschanged` during subscribe would leave the listener attached | unsubscribe after subscribe when already settled; fixed.
- No other findings.

## Verification evidence

```text
rtk npm test
# tests 90
# pass 90
# fail 0
```

```text
rtk npm run build
✓ built in 107ms
```

```text
PLAYWRIGHT_MODULE=... node scripts/screens.mjs
Screens: passed, including Read capture, cancel, blank failure, and Barcode/Text checks
exit=0
```

New unit tests failed before the change for the intended reasons (missing `buildReadDocument` export, `tableLayoutFailed` validation rejecting documents, speech reporting "unavailable" at once).

## Out of scope and adjacent notes

- 33-read-plan.md still lists the old `ReadDocument` shape and nutrition types; its scope change section already records the drop, so it was left as a plan record.

## Docs

- This section only. No README or changelog change: no user-facing command or setting changed.

### Unverified

- The new screens checks for F1 and F4 were not run against the old code to show them failing.
- F2, F3 and F5 were traced in source and not reproduced in a browser.
- F6: browsers that fill voices late, and whether 1000 ms is enough on them, need device checks.
- Android back gesture on the failure sheet, iOS frame capture after F4, and pinch zoom kept across Barcode/Text need real devices.

# T10: Live hints, quality gates and Add more

## Spec read and assumptions

Building: live capture hints, cause-specific read failures and multi-photo reads for Read mode users. Done means the pill advises on blur, glare and darkness without blocking the shutter, a failed read names its cause, and Add more appends parts that Done will not discard silently.

- Git remains with the lead. No branch, commit, stash, reset or push was used.
- Dark is checked before blur: Laplacian variance cannot be measured on an underexposed frame. Otherwise the design order holds (blur, then glare).
- Dark uses the 99th-percentile luma, not the mean, so white print on a black label is not called dark.
- A frame with almost no detail (luma variance under 16) is never called blur; the pill keeps "Fill the frame with the text".
- Overlap removal drops only the leading lines of a new part that exactly match one of the previous part's last five lines. If that would empty the part, the part is kept whole, so a photo never becomes a blank Part n.
- With 2 or more parts, every part gets an h2 label, Part 1 included, and detected headings become h3. The design draws only "Part 2", so labelling Part 1 keeps the heading levels unbroken.
- Done confirmation offers Discard and Keep reading (Save is T14). Escape on the confirmation keeps reading; it never discards.
- The curve cause (READ_FAIL_CURVE) is not built: the design leaves detection to engineering and nothing in the OCR result identifies it reliably.

## Spec coverage

| Requirement | Files | Test |
|---|---|---|
| `assessFrame` blur, glare, dark, ready | `src/read-quality.ts` | `tests/read-quality.test.ts`: planted sharp, defocused, glare, small highlight, dark, black label, flat frame, size mismatch |
| `assessRead` none, small, unclear, ok | `src/read-quality.ts` | `tests/read-quality.test.ts`: empty, blank words, small, majority unclear, exactly half, small over unclear, ok |
| Hints sampled every 300 ms in Read only, pill throttled, spoken at most every 4 s, shutter never disabled | `src/main.ts` (`sampleReadHint`, `startReadHints`, `stopReadHints`) | screens: dark clip shows and announces "Too dark: find more light" with the shutter enabled |
| Failure sheet cause from `assessRead` | `src/main.ts` (`processRead`), `src/strings.ts` | Unit tests for the gate; screens blank clip still reaches "No text found" |
| Add more appends a part, exact join duplicates dropped | `src/read-structure.ts` (`structurePage`, `pageLines`), `src/main.ts` | `tests/read-structure.test.ts`: join trimming, older lines kept, full repeat kept whole, line order; screens: Part 1 and Part 2 labels, focus on Part 2, "Part 2 added." |
| Back to text, Retake and Retake part n | `index.html`, `src/main.ts`, `src/styles.css` | screens: Retake part 2 returns to part 2 capture, Back to text restores Part 1 alone, Retake label |
| Done asks before discarding 2 or more parts | `index.html`, `src/main.ts`, `src/styles.css` | screens: confirmation with focus on Keep reading, Escape keeps reading, Discard returns to the camera chrome |
| Barcode, Text, chooser, zoom and the F1 to F9 fixes intact | `src/main.ts` | Existing screens checks, including the F1 and F4 checks, pass unchanged |

## Thresholds and evidence

Measured on 2026-12-10 with the 26 iPhone photos in samplephotos/ (git-excluded). Each photo was cropped to a guide-like centre (92% width, 60% height) and scaled to a 320 px long edge, then degraded synthetically. Every check went through `assessFrame` itself:

| Set (26 frames each) | Result |
|---|---|
| Sharp originals | 26 ready |
| Gaussian blur, 1 px at 320 px | 25 blur, 1 ready |
| 30% exposure | 26 dark |
| White ellipse over about 6% of the frame | 26 glare |

- Blur: Laplacian variance divided by luma variance under 0.1. Sharp photos scored 0.134 or more and blurred copies 0.109 or less. Raw Laplacian variance overlapped (sharp minimum 276 against a blurred maximum of 311), so the ratio is used. Confidence MED: live video frames are softer than processed stills. One-axis motion blur is not detected; a 5 px horizontal smear still scored up to 0.47.
- Glare: more than 3% of pixels at luma 250 or above. The photos peaked at 1.6% (IMG_5246, a glossy bottle). Confidence MED.
- Dark: 99th-percentile luma under 100. The photos' minimum was 173, and quarter-exposure copies scored 43 to 59. Confidence MED; real dim-room frames carry sensor noise that was not simulated.
- Too small: median word box height under 14 px. Run on the prepared 2000 px PNGs with tesseract.js 7.0.0 at PSM 3: photos that read had medians of 18 to 49 px, except IMG_5247 at 14 (46% unclear, passes). At 40% scale most fell to 8 to 12 px. Confidence MED; app stills are guide crops at up to 2600 px, so their text is larger.
- Unclear: more than half of the words under confidence 60, as the plan states. Full-size photos that read stayed at or under 49% (IMG_5239 and IMG_5240 sit at 49%). The noise reads IMG_5228 and IMG_5243 reached 91% and 83%.

## Design decisions

- HIGH | `read-quality.ts` is pure and takes RGBA from `getImageData`, so the planted-frame tests run in Node.
- HIGH | Reuse: `guideCrop` for the hint crop, `setPill` and `announce` for output, `structurePage` with a part number and previous lines for joins, and `buildReadDocument` for the parts.
- HIGH | The pill changes only after the same hint holds for two samples (about 600 ms). Speech fires only when the text differs from the last one spoken and at least 4 s have passed.
- MED | Hints pause while OCR loads, a status flash shows, a sheet or panel is open, or the video is frozen. To support this, `setPill` now zeroes `pillTimer`, so a pending flash can be detected.
- HIGH | The reader has its own live region (`#read-result-live`), routed through `announce`, so "Part n added." and the confirmation reach screen readers inside the modal.
- MED | Leaving the reader for the camera (Done, Discard, Add more, Retake) focuses Take photo once the camera restarts, per design section 6. Done used to leave focus on History.

## Self-review

- R1 | HIGH | src/main.ts sampleReadHint | `pillTimer` was never zeroed after use, so the first status flash would have stopped all hints | `setPill` zeroes it; fixed before the first run.
- R2 | MED | src/main.ts takeReadPhoto | stopping hints at capture left them stopped after Cancel or Retake from the failure sheet, because `returnToLiveCamera` does not restart them | removed the stop; sampling already skips frozen or busy states.
- R3 | LOW | scripts/screens.mjs | the first screens run failed "Discard did not return to the camera": the check used visibility while the camera restart was still pending | the check now reads the `hidden` state, which keeps the existing pending-restart check for Barcode.
- No other findings.

## Verification evidence

```text
rtk node --test tests/read-quality.test.ts
# tests 14
# pass 14
# fail 0
```

```text
rtk npm test
# tests 108
# pass 108
# fail 0
```

```text
rtk npm run build
✓ built in 96ms
```

```text
PLAYWRIGHT_MODULE=... node scripts/screens.mjs
Screens: passed, including Read capture, Add more, Done confirmation, dark hint, cancel, blank failure, and Barcode/Text checks
exit=0
```

- `rtk git diff --check`: exit 0.
- New unit tests failed before the code existed: the module was missing, and `pageLines` was not exported.
- New screenshots: `16-read-add-more`, `17-read-two-parts`, `18-read-done-confirm` and `19-read-hint-dark`, in light and dark. `scripts/make-read-video.py` gained `--dark`.

## Out of scope and adjacent notes

- SUSPECTED: `announce` targets `#live` while the Read processing and failure sheets are open as modals. Content outside a modal is inert, so stage announcements may not be spoken. Not changed.
- `READ_UNREADABLE` and `READ_TIPS_TEXT` predate Add more. The design versions add "use Add more" and two more tip lines. Not changed.
- Save, Share, the Save and close option and History rows for reads remain T14.

## Docs

- README Read mode paragraph: describes the hints, Add more, Back to text, Retake, the Done confirmation and the failure causes. No changelog exists.

### Unverified

- Thresholds on live iPhone and Android video frames. Calibration used processed stills and synthetic degradations, not device frames, and did not cover one-axis motion blur or real low-light noise.
- The blur and glare hints in a browser: the fake camera covered only the dark hint.
- The "too small" and "unclear" failure sheets in a browser: covered by unit tests only.
- A screens run of an Add more photo whose leading lines repeat the previous part: the fake clip is static, so its Part 2 repeats Part 1 in full and is kept whole by design. Join trimming is unit-tested only.
- Hint announcements with VoiceOver and TalkBack, and the hint loop's cost on older phones.

# T14: Saved reads in the merged History

## Spec read and assumptions

Building: on-demand saved reads in the existing History for Read mode users. Done means Save stores the text and never the photo; History merges scans and reads by time, and a Read row reopens the reader with Delete; Clear all clears both stores honestly; and Done offers Save for 2 or more unsaved parts.

- Git remains with the lead (T10 is committed as badd21b). No branch, commit, stash, reset or push was used.
- A saved read opens over the open History panel; Done returns to History and focuses its row. It has no photo and no camera context, so Add more and Retake are hidden and Delete replaces Save (U2, U4).
- "Saved" means the reader shows exactly what was saved: Add more or Retake part n makes the read unsaved again, so Save is enabled again. The earlier entry stays in History as it was.
- The Done confirmation for 2 or more unsaved parts offers Save and close (primary), Keep reading, and Discard. The brief makes Save the primary option; the design's "Close" is "Discard" since T10. Focus starts on Keep reading, the safe option.
- Read rows show the title, a one-line preview (the text after the title, at most 80 characters) and the meta line `time · n parts · n unclear · truncated`, with zero counts and single parts omitted.
- Delete confirmation reuses the reader confirm bar: `Delete this read? This can't be undone.` with Cancel and Delete.
- Save failure text is new, because the design points to an "existing storage message" that only mentions scans: `Couldn't save. Storage on this device is full or turned off.`

## Spec coverage

| Requirement | Files | Test |
|---|---|---|
| Save in the dock, then Saved and disabled; honest failure | `index.html`, `src/main.ts` (`saveRead`, `renderSaveState`), `src/strings.ts` | screens: no entry after capture (no autosave); forced storage failure shows the message and leaves Save enabled; Save then Saved, disabled, "Saved to History", 1 stored entry |
| History merges both stores by time; Read rows open the reader, scan rows still copy | `src/read-history.ts` (`mergeHistory`, `readPreview`), `src/main.ts` (`renderHistory`, `readRow`, `scanRow`) | `tests/read-history.test.ts` merge order and tie rule; screens: DOM order equals both stores sorted by time, Read tag, row hint "Opens the text" |
| Counts and empty state cover both | `src/strings.ts` (`HISTORY_COUNT_MIXED`, `CTRL_HISTORY_ARIA`, `HISTORY_EMPTY_BODY`), `src/main.ts` (`updateHistoryEntryPoints`) | `tests/read-history.test.ts` count strings; screens: "6 scans, 2 saved reads on this device" |
| Opened from History: Delete instead of Save, with confirmation | `src/main.ts` (`openSavedRead`, `closeSavedRead`, `showReadConfirm`) | screens: saved title as h1, text present, Delete shown and Save and Add more hidden; Done returns focus to the row; Cancel keeps the entry; Delete removes it and announces "Read deleted." |
| Clear all clears both and reports failure honestly | `src/main.ts` (Clear all handlers), `src/strings.ts` (`CONFIRM_CLEAR_MIXED`) | unit test for the question; screens: question names both counts; a refused read-store removal shows "Couldn't clear history. Try again." and keeps the read row; the retry empties both keys and shows the empty state |
| Done confirmation gains Save | `index.html`, `src/main.ts` | screens: after Add more, Done shows Save and close; it saves the 2-part read and closes |
| Barcode, Text, chooser, zoom, capture, Add more, read aloud intact | `src/main.ts` | Existing screens checks pass unchanged, including the T10 Discard path |

## Design decisions

- HIGH | Reuse: `ReadHistory` from T4 as is (cap, 32 KB truncation, storage failure results) and the existing History row, tag and confirm-bar styles. `formatScanTime` formats Read rows too.
- HIGH | `mergeHistory` is pure and exists only for the view; storage keys stay separate (D7), and `scan-history-v1` is unchanged.
- HIGH | Save state compares the identity of the `readParts` array, so no separate dirty flag is needed.
- MED | Clear all tries both stores, then re-renders whatever remains before showing the failure, so the list never claims a clear that a reload would undo.
- MED | A back gesture with a saved read open closes the reader and History together. Going back to History alone would need a second history-stack entry.
- `renderHistory` was split into `scanRow` and `readRow`. The scan row code is unchanged apart from re-indentation.

## Self-review

- R1 | LOW | src/main.ts closeSavedRead | Done from a saved read did not stop speech the way the capture paths do | now stops speech and announces "Reading stopped" like `readerToCamera`.
- No other findings.

## Verification evidence

```text
rtk npm test
# tests 111
# pass 111
# fail 0
```

```text
rtk npm run build
✓ built in 102ms
```

```text
PLAYWRIGHT_MODULE=... node scripts/screens.mjs
Screens: passed, including Read capture, Add more, Done confirmation, saved reads and mixed History, dark hint, cancel, blank failure, and Barcode/Text checks
exit=0
```

- The new unit tests failed before the change because the `mergeHistory` export was missing.
- `rtk git diff --check`: exit 0.
- New screenshots: `20-read-saved`, `21-history-mixed`, `22-read-delete-confirm` and `23-history-clear-mixed`, in light and dark.

## Out of scope and adjacent notes

- Share (`navigator.share`) and the dock icons from design section 3.4.6 are not built. The dock remains Copy, Save or Delete, and Done.
- The SUSPECTED inert live region during the Read processing and failure sheets (T10 note) still applies.

## Docs

- README: the History bullet covers saved reads and Clear all; the Read mode paragraph covers Save, the Done choices and Delete; the privacy line names saved reads in `localStorage`. No changelog exists.

### Unverified

- Real-device storage quota behaviour (iOS Safari private mode, a full quota). The failure paths were forced by patching `Storage.prototype` in the browser test.
- The truncated-save path (`READ_TRUNCATED` status and the "truncated" meta) in a browser. The truncation logic is unit-tested in T4; the UI wording was reviewed in source only.
- VoiceOver and TalkBack with the reader open over History, and the back gesture closing both.

# iPhone fix round (B1, B2)

## Spec read and assumptions

Building: fixes for two defects found on the user's iPhone (Safari, dark theme): a squeezed Resume button in the reader dock, and steps shown out of order with neighbouring-column text merged into them. Done means equal, fitting dock controls in every speech state, and steps and paragraphs that keep to their own column and printed order.

- Git remains with the lead (T14 is committed as ae7eabe). No branch, commit, stash, reset or push was used.
- (a) "A permutation of a run" is read as consecutive numbers starting at the group's lowest number, not only 1..n, so a part that starts at step 4 also sorts.
- (b) A word gap wider than 2.5 word heights splits a line, except when the text after the gap is a value (starts with a digit or `<>~%.,-`) and not a step number. This keeps nutrition rows such as "Energy 464kJ 5%" whole, even though tables are out of scope, because splitting them listed every label before every value.

## Photo investigation

Tesseract.js 7.0.0, PSM 3, the 26 prepared 2000 px PNGs (22 returned text). None of the photos contains the pack from the iPhone screenshot, so that exact case could not be replayed.

- Lines span columns: Tesseract often joins text from two columns into one line with a wide word gap. Examples: IMG_5245 `minutes. [394 px] New`, IMG_5232 `2g [373 px] Niacin (vit B3) [350 px] 25%`, IMG_5233 `Energy [5.8 word heights] 464kJ`. The gaps measured 2.8 to 73 word heights; the gaps between words in prose sit under 1. This matches "1. Remove bag from box. : If you're not 100% happy" in the screenshot.
- Block order is not reading order: blocks did not run top to bottom in 12 of the 22 photos (for example, IMG_5242 lists the sideways warning at the left after the centre text). Side-by-side block pairs appeared in 9 photos.
- Old continuation rule: a line joined the previous step or paragraph on vertical closeness and left-edge alignment alone, across Tesseract blocks. A neighbouring-column line that happened to align was appended to a step.
- After the fix, every one of the 22 photos keeps every word (word count before and after equal). Stray fragments such as "New" and "ak" in IMG_5245 now stand as separate short or unreadable blocks instead of joining instructions. Nutrition rows in IMG_5233 stay paired.

## Causes and fixes

- B1 cause: `.reader-size-controls` was a flex row. `.btn` sets `width: 100%`, and `#read-aloud` had `flex: 1` with a zero basis. In the speaking and paused states, Smaller and Stop took their full width and Read aloud shrank to its minimum (54 px measured with the old CSS at 320 px and 390 px), so "Resume" overflowed.
- B1 fix (`src/styles.css`): both dock rows are grids with equal `minmax(0, 1fr)` auto columns; hidden buttons take no column, and dock buttons use 8 px side padding. Measured with the new CSS: every control is 89 px at 320 px and 112 px at 390 px. The 3-button Done confirmation wraps on narrow screens.
- B2 cause: see the investigation above. Tesseract joins columns into single lines; the parser trusted block order and merged lines across blocks; and steps were shown in the order seen.
- B2 fix (`src/read-structure.ts`):
  - `splitLine` cuts lines at column gaps.
  - `readingOrder` is a recursive cut: columns left to right where a clear vertical gap of at least one median line height runs the full height, otherwise rows top to bottom. Sets with no clean cut keep Tesseract's order.
  - Continuation and paragraph merges require the same OCR block.
  - A steps group whose numbers form a consecutive run is sorted ascending and loses the check note. Gaps and repeats keep printed order and the note.
  - No text is dropped; a unit test checks word preservation.

## Spec coverage

| Requirement | Files | Test |
|---|---|---|
| Dock controls equal and fitting in idle, speaking and paused states, with Save, at 320, 375 and 390 px, and at the largest size | `src/styles.css` | screens: `dockFits` checks every visible dock button's `scrollWidth <= clientWidth` at 3 widths in idle, speaking, paused and size 5; scratch replay of the old and new CSS (54 px overflow before, 89 px after) |
| Steps that are a shuffled run show ascending | `src/read-structure.ts` | `tests/read-structure.test.ts`: 3, 1, 2 shows 1, 2, 3 without the note; 2, 1, 4 keeps printed order with the note |
| No merge across a column gap or across blocks | `src/read-structure.ts` | tests: a spanning line splits, and the right column joins its own paragraph; separate blocks stay separate; a table row stays whole; a step after a gap still splits |
| Blocks top to bottom, then by column | `src/read-structure.ts` | tests: full-width heading first, then the left column, then the right; the existing interleaved-columns test |
| Never drop text | `src/read-structure.ts` | test: every word survives splitting and reordering; 22 real photos keep their word counts |

## Self-review

- R1 | MED | src/read-structure.ts splitLine | the first version split nutrition rows into label and value columns (IMG_5232, IMG_5233 replays) | values after a gap stay on the row unless they are a step number; added a test. That test was written after the change, so it was not seen failing first.
- No other findings.

## Verification evidence

```text
rtk npm test
# tests 118
# pass 118
# fail 0
```

```text
rtk npm run build
✓ built in 102ms
```

```text
PLAYWRIGHT_MODULE=... node scripts/screens.mjs
Screens: passed, including Read capture, Add more, Done confirmation, saved reads and mixed History, dark hint, cancel, blank failure, and Barcode/Text checks
exit=0
```

- Before the fix, 3 of the new structure tests failed: shuffled steps, the spanning line and the cross-block merge.
- `rtk git diff --check`: exit 0.

## Out of scope and adjacent notes

- Steps split into separate groups by other text (for example "4." in one block and "1." to "3." in another) are not merged or reordered across groups. Each group is ordered on its own.
- Left-edge noise columns (IMG_5232: "e", "gt", "1s") now read before the main text, because the column cut treats them as a column. They were noise before as well.

## Docs

- This section only. README behaviour descriptions remain accurate. No changelog exists.

### Unverified

- The pack in the iPhone screenshot: it is not among the sample photos, so the B2 fix is verified against similar layouts and unit cases, not that photo.
- iPhone Safari dock layout: checked in Chromium emulation at 320, 375 and 390 px only. Safari's text metrics and the iOS bold-text setting may differ.
- Reading order on real curved or rotated packs, where column gaps are not vertical.
