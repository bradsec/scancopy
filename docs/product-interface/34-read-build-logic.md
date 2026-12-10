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
