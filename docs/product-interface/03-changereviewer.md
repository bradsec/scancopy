# Change review

## Change and intent

Base: empty tree. Head: current working tree, treated as one new app. No git history or diff was used. Added: all project files, 0 removed lines. Reviewed app files: `src/*.ts` (1,169 lines), `src/styles.css` (817), `index.html` (147), `vite.config.ts` (31), `public/_headers` (8), `package.json` (19), and the brief and builder report. The 1,240-line lockfile, design documentation, screenshots, and screenshot tooling received only a scope skim.

Change: build a static phone barcode scanner so users can scan, copy, and revisit local scan history. Intent is stated in `docs/product-interface/00-brief.md` and `02-webdeveloper.md`.

## Verdict

**CHANGES REQUIRED**, F1 and F2 decide. Confidence: HIGH, from direct source traces. Impact if wrong: HIGH, missing promised formats and leaked camera tracks. Regression likelihood: MEDIUM, requiring a partial native format set or overlapping camera switches. Test protection: LOW, no project test script. Recoverability: HIGH, a reload ends leaked tracks; selecting the ponyfill restores formats after a fix. F3 and F4 also need fixes before merge.

## Findings

F1 | HIGH | src/decoder.ts:30 | Choosing native detection when it supports only some requested formats silently drops the rest | `getSupportedFormats()` returns `['qr_code']`, then an EAN-13 never reaches the ponyfill (`src/decoder.ts:26-36`) | Use native only when it covers every required format, or combine native and ponyfill results | HIGH

F2 | HIGH | src/camera.ts:72 | Overlapping camera starts overwrite `#stream` without stopping the earlier resolved stream | Two rapid Switch taps call `switchCamera()` twice (`src/main.ts:474-485`); both `start()` calls await `getUserMedia()` at `src/camera.ts:68`, then each assigns `#stream`, leaving one track unreferenced by `stop()` at `src/camera.ts:83-87` | Serialize switches or invalidate stale starts and stop their returned streams before assignment | HIGH

F3 | MEDIUM | src/history.ts:32 | Stored entries accept finite timestamps outside the JavaScript Date range, then history rendering throws | `scan-history-v1` contains `[{'value':'x','format':'ean_13','time':1e300}]`; `isEntry()` accepts it, and `formatScanTime()` calls `Intl.DateTimeFormat.format()` on an invalid date (`src/history.ts:96-108`, `src/main.ts:524`) | Reject timestamps whose `new Date(time)` is invalid during storage validation | HIGH

F4 | MEDIUM | src/history.ts:68 | Clear reports success even when removal fails, leaving the old history in persistent storage | `removeItem()` throws after the initial storage probe succeeded; `src/main.ts:581-587` announces “History cleared,” but reload restores the entries | Return the storage failure and show a failed clear state, or preserve entries until removal succeeds | HIGH

## Callers and sibling paths checked

Traced `Camera.start/stop/switchCamera` through start, switch, visibility, pagehide, and scan again. Traced `getDetector` through boot and scan startup, and `ScanHistory` through detection, rendering, copy, and clear. The single decode loop uses one in-flight `detect()` per token; `stopLoop()` invalidates pending results. Clipboard success follows resolved `writeText()` in result and history paths. Decoded and stored values reach `textContent`, and no URL open path was found. The build emits a local wasm asset. The HTML uses `muted` and `playsinline`; camera permission query failure falls back to Start. No changed public API, config format, or storage key was found against the supplied brief.

## Check results

Checked state: current working tree, which is the defined head for this review. `package.json` defines typecheck and build; it defines no test or lint script.

`rtk npm run typecheck` (exit 0):

```text
> typecheck
> tsc --noEmit
```

`rtk npm run build` (exit 0):

```text
> build
> tsc --noEmit && vite build
dist/assets/zxing_reader-DphUacma.wasm  946.30 kB │ gzip: 415.40 kB
✓ built in 55ms
```

## Not reviewed or not verified

No real iPhone or Android camera was available. Native `BarcodeDetector`, torch, permissions, visibility restoration, VoiceOver, TalkBack, and clipboard behavior on those devices were not exercised. No runtime server was started. The build verifies emitted assets, not Cloudflare Pages CSP response headers at runtime. Screenshots, the full lockfile, and screenshot tooling were skimmed because they do not drive the shipped scan path. Package API judgments used local `barcode-detector` 3.2.5 README and `zxing-wasm` 3.1.8 type declarations, accessed 2026-12-09; no current browser support claim was needed.

Unverified: device behavior, runtime CSP response, visual accessibility, and the generated and tooling files listed above.

## Re-review after fix round 1

Reviewed the builder's fix summary in `02-webdeveloper.md` and the affected current code. No git history or diff was used.

| ID | Status | Evidence |
|---|---|---|
| F1 | verified fixed | `src/decoder.ts:26-53`: native detection requires all 13 formats; otherwise the ponyfill handles the full set. |
| F2 | verified fixed | `src/camera.ts:63-93,96-102`: superseded starts stop their returned tracks. `src/main.ts:524-543` prevents overlapping switch taps. See N1 for a new visibility race. |
| F3 | verified fixed | `src/history.ts:25-34,78-85`: stored entries with dates outside the valid range are filtered before rendering. |
| F4 | verified fixed | `src/history.ts:64-75`, `src/main.ts:653-666`: failed removal preserves entries and reports failure instead of success. |
| A01 | verified fixed | `index.html:100-101,117-118`, `src/main.ts:102-112`: each modal has a status region; announcements target the open modal. |
| A02 | verified fixed | `index.html:106`, `src/main.ts:483-490`: a failed result Copy focuses and selects the complete read-only value. |
| A03 | verified fixed | `src/main.ts:605-624`, `src/styles.css:820-827`: failed history Copy shows, focuses, and selects a full-value field. |
| A04 | verified fixed | `src/main.ts:277-285`, `src/strings.ts:45-46`: the torch's accessible name matches its visible state label. |
| A05 | verified fixed | `src/main.ts:263-274,496-503`, `src/styles.css:109-112,442-446`: camera opens on a visible control, and focused elements retain a visible-focus rule. |

### New findings

N1 | MEDIUM | `src/main.ts:213-241,325-339` | Returning to the page while `camera.start()` is pending can leave startup stopped | Hide the page during a pending `getUserMedia()` call, then show it before that call resolves. The visibility handler clears `resumeOnReturn` and calls `startCamera()`, but `starting` makes that call return. The stale start later returns `false` with no resume request left; the camera stays off until another user action | Keep the resume request until the pending start settles, then start once | HIGH

### Verdict

**CHANGES REQUIRED**, N1. `rtk npm run build` passed (exit 0; TypeScript and Vite build).

Unverified: N1 on a real device; iOS Safari selection behavior; VoiceOver and TalkBack announcements; native detector and camera paths on hardware. No server or manual browser test ran.
