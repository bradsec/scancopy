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
