# Read mode change review

## 1. Change and intent

Range 2d9c027^..1685f21 (5 commits; 21 files in src, tests, scripts and index.html; +1727 / -41; PNGs skipped). Checked-out HEAD is 1685f21, clean tree.

Change (stated in 33-read-plan.md, including "Scope change"): add a text-only Read mode (still capture, page OCR, reader with five sizes, Copy, read aloud) so that people can read small print, with nutrition tables dropped; restore the yellow accent (902ac5f).

## 2. Verdict

CHANGES REQUIRED, decided by F1 (HIGH) with F2, F3, F4 and F5. Confidence HIGH (F1, F4, F5 traced line by line; F2, F3 traced, timing-dependent).

- Impact: medium. The camera view stays frozen or runs behind the reader; no data loss.
- Likelihood: medium. Escape or the Android back gesture on the failure sheet, and app switching during a read, are ordinary actions.
- Protection: low. Screens cover capture, cancel and the blank failure, but not Escape on the failure sheet, a hide during processing, a cancel during decode, or launch in a restored Read mode.
- Recoverability: high. All findings are in-memory UI state. Switching mode or reloading recovers, and nothing is persisted yet except read-size-v1 and scan-mode-v1, which are both validated.

## 3. Findings

F1 | HIGH | src/main.ts:1659-1664, 1877-1885 | The failure sheet has no `cancel` handler (only `close()` calls at 1916, 1923). Escape closes it natively, so the frozen frame stays (video paused and hidden, `locked`, empty pill) and `readStill` is kept. On browsers without ImageCapture (iOS Safari), the next shutter press falls back to drawing the paused video (src/camera.ts:133-143), which reads the old frame again. | Escape key, or a back gesture that closes the modal, on "Couldn't read this" | Add `el.readFailure.addEventListener("cancel", e => { e.preventDefault(); el.readRetake.click(); })`, and add a screens step for Escape on the failure sheet | HIGH

F2 | MEDIUM | src/main.ts:1859-1885 | No token check after the photo decode await (`createImageBitmap` or `image.decode`). A Cancel during decode runs `showLiveVideo()`, then the resumed code freezes the frame and clears the pill before the token check at 1888. The live view stays frozen with the shutter enabled. | Cancel (or Escape) on the processing sheet while a large ImageCapture JPEG decodes | Add `if (token !== readToken) return;` after dimensions are known and before the freeze block | MED

F3 | MEDIUM | src/main.ts:601, 1830-1832, 497-504 | `suspendCamera` sets `resumeOnReturn` from `!el.camera.hidden && !el.result.open && ...` and ignores the Read sheets. A hide during processing is followed by `processRead` stopping the camera and opening the reader. On return, `resumePending` starts the camera, and `showCameraView` unhides it behind the open reader (camera light on, battery use) until Done restarts it again. | App switch or screen lock while "Reading" is shown | Exclude `readProcessing`, `readFailure` and `readResult` in `resumeOnReturn` and in the `showCameraView` guard | MED

F4 | MEDIUM | src/main.ts:1347-1350, 479-481; src/camera.ts:54-56 | `setMode` restarts the stream on every mode change, not only when the profile changes (32-read-design.md I1 specifies a restart on change to Read). Barcode/Text switches now flash the stream and reset pinch zoom to 1 (a regression to the user decision on pinch zoom). In a rapid second switch, `camera.active` is false while the first start is pending, so the stream keeps the previous profile. For example, Text then Read quickly leaves Read at 1280x720 on iOS frame capture. | Switching Barcode/Text while zoomed; two mode taps within a camera start | Restart only when `(mode === "read") !== (previous === "read")`; after a pending start settles, compare the profile and restart if stale | HIGH

F5 | MEDIUM | src/main.ts:248-251, 571-575, 504, 1854 | When the app launches in a restored Read mode (scan-mode-v1), nothing calls `ensureOcr` (callers: 1352, 1359, 1504, 1954, all on mode change, Text resume or retry). The pill shows `READ_PILL_READY` while OCR is idle. The first shutter press then runs the full language download inside `reader.load(() => undefined)`, with the sheet fixed at "Preparing" 10%, and `ocrState` stays idle. | Reload or relaunch after using Read | Call `ensureOcr()` in the Read branch of `resumeScanning` when `ocrState === "idle"`, matching `resumeText` | HIGH

F6 | MEDIUM (SUSPECTED) | src/speech.ts:46 | `start()` reports "unavailable" when `getVoices()` is empty at tap time. Browsers that load voices asynchronously return an empty list on the first call, so the first tap shows "Read aloud isn't available" although speech works. | First Read aloud tap in a browser that populates voices late | When the list is empty, wait once for `voiceschanged` (short timeout) before declaring unavailable | LOW

F7 | MEDIUM | src/styles.css:1108 (added in 1685f21) | In the light theme, the current-sentence cue is tint on bg at 1.06:1, with a yellow underline against the tint at 1.31:1. Both are below the 3:1 non-text contrast that 40-yellow-palette.md requires ("yellow on a light surface is not used as a required cue without a contrasting edge"). Dark theme: tint on bg 1.41:1, underline is yellow at about 8.8:1. | Read aloud in the light theme | Use `border-bottom-color: var(--accent-edge)` (17.80:1 on surface) for the current sentence | HIGH

F8 | LOW | src/read-structure.ts:12; src/read-history.ts:10, 36-38, 46; src/main.ts:1819 | Fields left from the nutrition path: `unclearCells` and `tableLayoutFailed` stay in `ReadDocument`, and `cleanDocument` rejects saved reads without `tableLayoutFailed`. These freeze into the read-history-v1 format once T14 ships. `unclearWords` is hardcoded to 0 in main. | T14 saves documents in this shape | Remove the two fields and their validation before T14; compute `unclearWords` in one place | HIGH

F9 | LOW | src/main.ts:1914-1919 | Retry reopens the processing sheet without focusing `#read-stage` (`takeReadPhoto` focuses it at 1852), so focus lands on Cancel, unlike the first pass. | Retry after a recognition error | Call `el.readStage.focus()` after `showModal()` | MED

Checked with no finding:
- OCR text reaches the DOM only through `textContent` and `createTextNode` (main.ts appendMarkedText and renderReadDocument), so there is no HTML injection.
- `read-size-v1` and `scan-mode-v1` are allowlisted on read.
- The OCR worker serializes Text (PSM 6) and Read (PSM 3) jobs through `#pending`, and each job sets its own PSM, so there is no parameter race. `reset` waits for the pending job.
- Speech stops on Done, on reader close and on page hide. Cancel-driven `onerror` is ignored through the generation guard. A missing `speechSynthesis` leaves the control hidden.
- I probed guide crop bounds over 120 still/video/viewport combinations with a full-cover guide and found no out-of-bounds crop. Digital zoom is a CSS transform, which `getBoundingClientRect` includes.
- Chooser, code type lock and Text matching paths are unchanged apart from F4.
- No unused `READ_*` strings and no remaining nutrition modules.

## 4. Callers and sibling paths checked

- `camera.start` callers: `startCamera`. `capturePhoto`: `takeReadPhoto`.
- `TextReader.read` and `readPage`: the Text loop and `processRead`. `reset`.
- `ensureOcr` callers (4), `resumeScanning`, `showCameraView`, `suspendCamera`, `resumePending`, `visibilitychange`.
- Dialog `cancel` handlers: readProcessing and readResult have one; readFailure does not (F1). Other sheets are unchanged.
- `readText` and `cleanDocument` in read-history.ts (not wired into the UI yet; T14 pending).
- Sibling of F1 and F2: Retake and Done both call `showLiveVideo`; the Cancel path is correct apart from the decode window.

## 5. Check results

- `rtk npm test`: `# tests 87`, `# pass 87`, `# fail 0`.
- `rtk npm run build`: tsc and Vite passed (`✓ built in 111ms`).
- Screens script not run, per the brief. The lead reported at 1685f21: "Screens: passed, including Read capture, cancel, blank failure, and Barcode/Text checks".

## 6. Not reviewed or not verified

- 902ac5f was reviewed only for the contrast rule in 40-yellow-palette.md; icons and PNGs were not reviewed.
- scripts/screens.mjs and scripts/make-read-video.py were skimmed only.
- read-structure and read-sentences parsing heuristics were not re-audited beyond their tests.

Route fixes to the change author or debugengineer.

Unverified:
- F6 (SUSPECTED). This is unverified recollection: Chrome returns an empty `getVoices()` until `voiceschanged` fires. The MDN getVoices page (accessed 2026-12-10) does not state this; it only shows the `voiceschanged` re-population pattern.
- Unverified recollection: Chrome Android's back gesture fires `cancel` on modal dialogs. If so, F1 also triggers on Android.
- F2 and F3 are traced but not reproduced in a browser.
- Whether ImageCapture `takePhoto` applies hardware track zoom and matches the preview's centre crop, plus EXIF orientation of stills, needs device checks.
- The screens script was not run this session.
- No real iOS or Android device behaviour was checked.
