# Text mode review

Change: Add offline OCR scanning beside barcode scanning so a user can match, copy, and save printed codes. Intent stated in `10-text-mode-brief.md`; reviewed uncommitted working tree against `HEAD`. The tracked diff changes 22 files, 1,570 insertions and 44 deletions; new OCR, pattern, and test files are untracked.

Verdict: **CHANGES REQUIRED** (F1, F2, F3, F4, F5), confidence HIGH. Impact HIGH: a custom pattern can freeze the UI, and Text mode can copy wrong values. Regression likelihood MEDIUM: the supplied tests cover the happy path but not these triggers. Protection LOW: no check caps OCR text length or isolates regex matching. Recoverability MEDIUM: code can be reverted, but copied values and saved history require manual correction. Route fixes to the change author.

## Findings

F1 | HIGH | `src/patterns.ts:177` | A user regex runs synchronously on the UI thread with no OCR text length cap; the 200-character pattern cap does not bound matching work | Custom `^(a+)+$` passes `buildPattern`, then an OCR line of 30 `a` characters followed by `X` makes `findMatches` in `src/main.ts:1024` backtrack and stall the page | Run custom matching in an isolated worker with a time limit, or restrict accepted regex syntax and bound input length | CONFIDENCE HIGH.

F2 | HIGH | `src/patterns.ts:150` | Starts-with accepts letters after the prefix without requiring a numeric suffix, then confirms and copies them | Pattern `Starts with QP` and OCR word `QPHELLO` produce `QPHELLO` in History and clipboard after two reads, although the brief specifies letters followed by digits | Require a digit-like suffix before accepting the word, while preserving the documented optional total length | CONFIDENCE HIGH.

F3 | HIGH | `src/patterns.ts:131` | A digit-only suffix with no literal digit bypasses normalization, so Text mode can copy OCR letters as the code | Printed `QP058` recognized twice as `QPOSB` matches `Starts with QP` and is copied as `QPOSB` through `src/main.ts:1065-1069` | Normalize digit-lookalikes in the known numeric suffix; add a focused false-positive check for genuine letter suffixes | CONFIDENCE HIGH.

F4 | MEDIUM | `src/ocr.ts:47` | A failed language load rejects the race but leaves the spawned worker without a reachable termination handle; each retry can add another worker | `eng.traineddata.gz` returns 404 while core loading succeeds, then the user taps Try again repeatedly | Own worker creation or add cleanup on failure so retries terminate failed workers | CONFIDENCE HIGH, verified against local `tesseract.js` 7.0.0 `src/createWorker.js` and `src/worker/browser/spawnWorker.js`.

F5 | MEDIUM | `src/main.ts:1016` | Recognition errors become empty results, so the user sees a ready scanner that never reports a failed worker | `TextReader.read` rejects on a recognition failure; the catch clears `lines` and the loop continues | Enter a visible failure state and offer retry when recognition fails | CONFIDENCE HIGH.

F6 | MEDIUM | `src/main.ts:1033` | No test asserts the two-read confirmation or stale-read handling; the browser script waits for a result but never checks that one read is insufficient | A future one-read regression accepts a transient OCR misread and all 13 unit tests still pass | Add a controlled recognition test that releases reads one at a time and checks both acceptance and a changed second value | CONFIDENCE HIGH.

## Trace and checks

Callers and sibling paths checked: `buildPattern`, `parsePattern`, `parseStore`, `PatternStore`, `findMatches`, `TextReader.read`, `textTick`, `onTextMatch`, history rendering, clipboard handling, camera lifecycle, Barcode mode, and camera Switch. Existing history entries without `pattern` remain valid. Text rendering uses `textContent` or form values. The two-read value comparison and one-in-flight guard are present. CSP adds only `worker-src 'self'`; asset paths use `document.baseURI` and the relative Vite base. Local `tesseract.js` 7.0.0 source confirms the configured worker, core, and language paths avoid CDN fallbacks.

`rtk npm test` (exit 0):

```text
# tests 13
# pass 13
# fail 0
```

`rtk npm run build` (exit 0):

```text
✓ built in 74ms
```

Unverified: F1 has a traced execution path but no timed browser proof; F4 and F5 have source-level failure traces without a browser fault injection. Screenshot generation, real-device OCR speed and accuracy, accessibility audits, and browser verification under a nested relative deployment path were not run. Generated screenshots and bulk CSS were skimmed; no server was started.
