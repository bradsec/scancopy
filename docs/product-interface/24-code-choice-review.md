# Code choice review

## Change and intent

Base `HEAD 010f40e`; head is the uncommitted working tree. Scope: 37 tracked files (`+869/-138` text lines, plus binary PNG changes) and three new source/test files (255 lines). Generated screenshots were skipped; script changes were skimmed.

Change: add a persistent Barcode-mode type lock and a chooser for distinct codes in one frame, so users copy the intended code. Intent is stated in `21-code-choice-brief.md` (C1-C10) and specified in `22-code-choice-design.md`.

## Verdict

**CHANGES REQUIRED**, F1. Confidence **HIGH**: `tick` admits every code in the media frame at Area 1/1, while `object-fit: cover` hides most of a landscape camera frame on a portrait phone. Impact **HIGH** (wrong chooser and possible wrong pick); regression likelihood **MEDIUM** (multiple codes near the camera but outside the visible view); test protection **LOW** (fixtures center both codes); recoverability **HIGH** (no persisted data until pick; revertable code). F2 is a documentation nit.

## Findings

F1 | HIGH | `src/main.ts:677` | At Area 1/1 the chooser counts codes outside the visible camera view, then freezes and offers an unseen choice. `src/main.ts:680` passes the full `width` and `height` area to `codesInArea`; `src/main.ts:685` opens the chooser for both. | Trigger: a 1280×720 camera frame shown at 390×844 with `object-fit: cover`, one visible center code and another near the left media edge. The viewport displays only about 333 of 1280 media pixels horizontally. | Restrict Area 1/1 candidates to the media rectangle visible inside the camera viewport before distinct counting; add a portrait offscreen-code test. Route to change author. | HIGH

F2 | LOW | `README.md:26` | The Type Barcode format list omits UPC-E, although the type lock includes it. | Trigger: a user scans a UPC-E code under Type Barcode and checks the README for supported formats; the list says it is unsupported. | Add UPC-E to that Type Barcode list. Route to change author. | HIGH

## Callers and sibling paths checked

Traced `getDetectorFactory` through camera start and type selection; `codesInArea` through `tick`, the guide crop, and chooser; `coverTransform` and `placeMarkers` through marker layout; chooser pick and dismissal through copy, History, result, cooldown, and dialog guards. Checked scan-loop token invalidation on Type, mode, Area, and dialog changes. Checked Text mode's shared cooldown filter, zoom geometry, torch control, and the native detector fallback filter. No other caller of the removed decoder exports exists in `src`, `tests`, or `scripts`.

## Check results

Checked state: uncommitted working tree on `HEAD 010f40e`.

`rtk npm run build` (exit 0):

```text
> tsc --noEmit && vite build
✓ built in 101ms
```

`rtk npm test` (exit 0):

```text
# tests 50
# pass 50
# fail 0
```

No lint script is defined in `package.json`.

## Not reviewed or not verified

Regenerated PNGs were skipped as directed. `scripts/screens.mjs` and `scripts/make-test-video.py` were skimmed; the Playwright screenshot run was not repeated because it writes screenshot files. Native iOS/Android camera, pinch, clipboard, torch, screen reader, and rotation behavior were not exercised here. Builder claims about its earlier Playwright run were not verified this session. No language or library version judgment in the findings required current external documentation.

Unverified: Playwright screenshot run; device-only behavior; generated PNGs; builder's earlier Playwright claims.

## Re-review 1

**Change and intent:** Re-checked fix round 1 on uncommitted `HEAD 010f40e`: `visibleMediaArea` in `src/code-choice.ts:74`, its Area 1/1 caller in `src/main.ts:644`, the test in `tests/code-choice.test.ts:108`, and the README and DESIGN descriptions. The fix limits both single reads and chooser candidates to code centres visible in the camera viewport.

**Verdict: APPROVE (HIGH confidence).** F1 is resolved: `src/main.ts:644` measures the video and camera boxes, `src/main.ts:683` selects the visible area, and `src/main.ts:686` filters detections before choosing. The new test excludes an offscreen code at 390×844 and checks 2× digital zoom. F2 is retracted: `README.md:26` already listed UPC-E under Type Barcode when I reviewed it. My original F2 claim was incorrect. Impact if the geometry is wrong remains **HIGH**; regression likelihood **LOW** from the traced path; test protection **MEDIUM** (unit geometry, no offscreen browser fixture); recoverability **HIGH** (no persistence until a pick, code can be reverted).

**Findings:** No change needed in the fix round.

**Callers and regressions checked:** `visibleMediaArea` has one caller, Area 1/1 in `tick`. Reduced Area still uses `guideCrop`; both paths pass their own area to `codesInArea`. The helper accounts for `object-fit: cover`, digital `--zoom`, media bounds, and an empty or non-finite scale. The README and DESIGN descriptions match the new visible-centre rule. No public API, stored format, or config changed in this round.

**Check results:** The checked state was the uncommitted working tree on `HEAD 010f40e`. `rtk npm run build` exited 0:

```text
> tsc --noEmit && vite build
✓ built in 109ms
```

`rtk npm test` exited 0:

```text
# tests 51
# pass 51
# fail 0
```

**Not verified:** No browser test placed a code offscreen; the builder's Playwright result was not repeated. Native camera zoom and device-only camera, touch, clipboard, torch, and screen reader behavior were not exercised. The earlier broad review and generated screenshots were outside this fix-only re-review.

Unverified: offscreen browser integration; native camera zoom; device-only behavior; builder's Playwright claim.
