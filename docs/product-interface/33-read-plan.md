# Read mode implementation plan

Building: Read printed paragraphs, directions and labels for people who struggle with small print, done means a captured still becomes accessible, honest, offline readable text.

Approved spec: [brief](30-read-brief.md) R1-R6, [architecture](31-read-architecture.md) sections 2-8, [design](32-read-design.md) sections 2-8 and User approval. This plan is the handoff. The builder reads those documents with each task. Git remains with the lead ([session rules](20-session.md):5).

## Assumptions and fixed decisions

- Real iPhone photos are unavailable now. Use synthetic fixtures for parser development. Require the 20+ real-photo gate in T15 before release, after building. This reorders architecture section 8.1 only; it does not change the parser or release criterion. Confidence HIGH: the brief explicitly allows this sequence.
- Use the design's `Take photo` label, raw OCR plus visible `unclear`, five size steps with 24px default, save on demand, one merged History view, and Clear all for both stores ([approval](32-read-design.md):824). Confidence HIGH.
- Keep `Barcode | Text | Read`; no separate Label mode or cloud path ([architecture](31-read-architecture.md):22, [approval](32-read-design.md):824). Confidence HIGH.
- Use the architecture's conservative cross-column tolerance as a provisional *rejection* check: 10% or one last printed digit, whichever is larger ([architecture](31-read-architecture.md):139). An internally consistent OCR error can still pass, so label state `confirmed` means checks passed, never a guarantee of transcription accuracy. The real-photo gate must measure wrong confirmed cells. Confidence MED.
- The design's curved-surface-specific cause is optional when detectable ([design](32-read-design.md):244); otherwise use the general unclear-photo cause. Confidence HIGH.
- Do not change existing Type chooser, Text patterns, barcode behaviour, `scan-history-v1`, `scan-area-v1`, or current OCR thresholds. Read uses the same worker with per-call PSM and separate history ([session rules](20-session.md):11, [architecture](31-read-architecture.md):201). Confidence HIGH.
- The design's proposed `START_BODY`, `META_DESC`, and `DOC_TITLE` changes are **not approved** ([design](32-read-design.md):710). Leave those values unchanged unless the lead approves them. Confidence HIGH.

Tooling: Vite 8, vanilla TypeScript, Node test runner (`package.json:4-20`), local tesseract.js 7.0.0 (`src/ocr.ts:1-119`), Python/Pillow fake camera and Playwright screenshots (`scripts/screens.mjs:1-43`). `rtk npm test`, `rtk npm run build`, and the screenshot command below are project commands ([session rules](20-session.md):7-8). All `Done when` commands below are **proposed**, not run.

### Proof asks for hard-to-observe claims

| Claim | Planted case | Clean control | Real input and limit |
|---|---|---|---|
| No wrong NIP value marked confirmed | `1079`/`509` high-confidence OCR with mismatched units or ratio | Clean two-column synthetic NIP | 20+ own iPhone photos, manually transcribed cells. Synthetic pass cannot establish real-photo accuracy. |
| Guide covers only photographed text | Text just outside guide on still with different aspect ratio | Centred text entirely inside guide | iPhone `takePhoto` and frame fallback, portrait and landscape. Chromium cannot establish Safari coordinates. |
| R5 works offline | Remove network after first OCR use, reload, read fake label | Online read from fresh cache | iPhone airplane mode after first load. Vite preview proves built assets, not GitHub Pages cache or iOS eviction. |
| Screen readers preserve table meaning | Stacked NIP at 320px and 400% zoom | Normal-width semantic table | VoiceOver on iPhone and TalkBack on Android. DOM checks cannot prove spoken headers. |
| Speech resumes without losing a sentence | Pause midway through a planted long sentence | Start-to-end speech in browser | iPhone offline voice with VoiceOver. Headless speech mocks cannot prove audible continuity. |

## Coverage

| Requirement | Tasks |
|---|---|
| R1 full paragraph, large text, Copy, Read aloud | T1, T3, T5-T9, T15 |
| R2 NIP, correct columns, honest cell states, photo check | T1, T2, T5, T9, T11, T15 |
| R3 printed numbered steps | T1, T9, T15 |
| R4 guidance, failure, curved or glossy, Add more | T6, T10, T12, T15 |
| R5 offline after first OCR use | T13, T15 |
| R6 semantic text, screen reader, large text and reflow | T7-T12, T14, T15 |
| Approved U1-U7 and S1-S6 | T7-T14 |

## Tasks

Tasks marked parallel have disjoint files. Run `rtk npm test` and `rtk npm run build` after every integration task touching the app. Keep each task near 300 changed lines or less. If a UI slice exceeds that, split within its stated seam and keep the same acceptance check. No task commits: the lead owns git.

### Parallel group A: pure logic and capture, after T1 where noted

T1 | OCR document model and paragraphs/steps | blocked by: none
Files: Create `src/read-structure.ts` (new), `tests/read-structure.test.ts` (new).
Interfaces: `type ReadWord = { text: string; confidence: number; bbox: Bbox }`; `type ReadBlock = Heading | Paragraph | Steps | NutritionTable | Unreadable`; `type ReadDocument = { parts: ReadPart[]; unclearWords: number; unclearCells: number; tableLayoutFailed: boolean }`; `structurePage(blocks: readonly OcrBlock[]): ReadPart`. Define `Bbox`, `OcrBlock` and nested line/paragraph input types here, matching local Tesseract layout types (`node_modules/tesseract.js/src/index.d.ts:148-212`). Preserve source boxes on unclear words for photo check. `ReadPart` contains ordered blocks and a part number. Keep cells' three states as a shared discriminated union for T2/T4/T9.
Test first: `tests/read-structure.test.ts` through `structurePage`: wrapped lines and lowercase hyphen join; headings; `1, 2, 2, 4` stays printed and flags order; continuation lines; low-confidence word remains marked; mostly unclear line becomes unreadable; column order fixture. Test OCR text as data, including `<script>`.
Done when: `rtk node --test tests/read-structure.test.ts` passes those cases and `rtk npm run build` passes. Expected only; not observed.

T2 | Nutrition detection, grid and state validation | blocked by: T1
Files: Create `src/nutrition.ts` (new), `tests/nutrition.test.ts` (new).
Interfaces: `detectNutrition(blocks: readonly OcrBlock[]): { rectangle: Bbox } | null`; `parseNutrition(lines: readonly OcrLine[]): NutritionTable | null`. `parseNutrition` reads printed Per serve and Per 100 g/mL headers and serving fields from the lines. `null` means plain-text fallback and `tableLayoutFailed`. Use bbox x-centres, not text order, to assign columns. Raw OCR text and word bbox survive in each `confirmed | unclear | not-read` cell. No repair or computed display value. Check confidence >=70, grammar, row units, ratio and hierarchy per [architecture](31-read-architecture.md):125-146. Reject confirmation when serving size or both columns cannot support the ratio. Do not infer a missing cell from the other column.
Test first: `tests/nutrition.test.ts` through both exports: clean AU NIP rows; swapped OCR word order; missing column; invalid units; high-confidence `1079` and `509`; ratio mismatch; Saturated > Fat; Sugars > Carbohydrate; absent serving size; blank cell; raw uncertain text retained; fallback when fewer than two aligned columns. Include a non-nutrition label control.
Done when: `rtk node --test tests/nutrition.test.ts` passes and `rtk npm run build` passes. Expected only.

T3 | Sentence and speech text planning | blocked by: T1; parallel with T2, T4, T5, T6
Files: Create `src/read-sentences.ts` (new), `tests/read-sentences.test.ts` (new).
Interfaces: `speechUnits(document: ReadDocument): readonly SpeechUnit[]`; `type SpeechUnit = { text: string; part: number; block: number; sentence: number }`. One utterance per sentence; a table row is one unit. Render printed step numbers and expanded units, while unclear/not-read cells speak their state ([design](32-read-design.md):410-443).
Test first: `tests/read-sentences.test.ts` through `speechUnits`: multi-sentence paragraph, abbreviation/decimal control, `Step 2`, NIP row, unclear, not read, and empty block. Unit ordering must match DOM reading order.
Done when: `rtk node --test tests/read-sentences.test.ts` passes. Expected only.

T4 | Saved Read model and plain-text export | blocked by: T1; parallel with T2, T3, T5, T6
Files: Create `src/read-history.ts` (new), `tests/read-history.test.ts` (new).
Interfaces: `type SavedRead = { id: string; time: number; title: string; document: ReadDocument; truncated: boolean }`; `class ReadHistory { get entries(): readonly SavedRead[]; get available(): boolean; save(document: ReadDocument): { ok: boolean; entry?: SavedRead }; delete(id: string): boolean; clear(): boolean }`; `readText(document: ReadDocument): string`. Storage key `read-history-v1`, maximum 20 entries and 32 KB per entry. Title: first heading or first 40 characters. Truncate only at a complete block/cell boundary and flag it; reject an entry that cannot retain meaningful text. Save failure must not claim persistence. Validate untrusted JSON before rendering; never persist photos or boxes needed only for photo overlay ([architecture](31-read-architecture.md):169-173). Use `getStorage()` (`src/history.ts:16-26`) and `formatScanTime()` (`src/history.ts:106`).
Test first: `tests/read-history.test.ts` at `ReadHistory` and `readText`: no autosave; exact plain-text table and `(unclear)` marker; reload; malformed storage; cap; block-boundary truncation; storage quota failure; delete/clear failure retains entries; photo absent from serialized data.
Done when: `rtk node --test tests/read-history.test.ts` passes and `rtk npm run build` passes. Expected only.

T5 | Two-pass page OCR on existing worker | blocked by: T1; parallel with T2, T3, T4, T6
Files: Modify `src/ocr.ts:21-119`; Create `tests/read-ocr.test.ts` (new).
Interfaces: `TextReader.readPage(image: HTMLCanvasElement, mode: "page" | "table", rectangle?: Bbox): Promise<readonly OcrBlock[]>`. Set PSM 3 for page and PSM 4 plus `preserve_interword_spaces=1` for table *on every call*. Keep `TextReader.read(image): Promise<OcrLine[]>` on PSM 6 and preserve Text's thresholds. Serialize worker calls across Text/Read; a cancelled result may be ignored but must finish or reset before a new PSM call. Local `Worker.setParameters`, `recognize(..., { rectangle }, { blocks: true })`, and PSM values are verified in `node_modules/tesseract.js/src/index.d.ts:23-27,68-91,128-135`. 
Test first: `tests/read-ocr.test.ts` at `readPage` with a controllable worker seam or a small synthetic image: PSM sequence page/table/Text, rectangle, boxes/confidence, no concurrent parameter race, reset after failure. Avoid a test-only production hook; use the public `TextReader` seam where possible.
Done when: `rtk node --test tests/read-ocr.test.ts` and `rtk npm test` pass. Expected only.

T6 | High-resolution still and guide mapping | blocked by: none; parallel with T1
Files: Modify `src/camera.ts:36-96`; Create `src/read-crop.ts` (new), `tests/read-crop.test.ts` (new), `tests/read-camera.test.ts` (new).
Interfaces: `Camera.start(profile?: "scan" | "read"): Promise<boolean>`; `Camera.capturePhoto(): Promise<Blob | HTMLCanvasElement>`; `type ReadCrop = { x: number; y: number; width: number; height: number }`; `readGuideCrop(guide: Rect, media: Rect, still: { width: number; height: number }, video: { width: number; height: number }): ReadCrop | null`. Define `Rect` as the `{ left, top, right, bottom }` screen rectangle in this module. Read requests ideal 1920x1080 or available higher capability, falls back to current 1280x720 when rejected; takePhoto timeout about 3 s then video-frame fallback. Crop only the visible guide from the still, accounting for `object-fit: cover`, digital zoom and differing still/preview aspect ratios. Keep crop coordinates for photo checks; downscale long edge to about 2600 px without upscaling. Reuse `coverTransform()` (`src/code-choice.ts:50`) and current `guideCrop()` logic (`src/main.ts:1410-1425`) where possible.
Test first: `tests/read-crop.test.ts` through `readGuideCrop` for cover/zoom/aspect mismatch, clipped guide and invalid dimensions; `tests/read-camera.test.ts` at `Camera` with fake media for takePhoto success, timeout/rejection fallback, stream constraint failure and stale start generation.
Done when: `rtk node --test tests/read-crop.test.ts tests/read-camera.test.ts` and `rtk npm run build` pass. Expected only; iPhone capture remains unverified.

### Integration sequence

T7 | Read camera mode and processing/failure shell | blocked by: T5, T6
Files: Modify `src/main.ts:209-234,389-527,1294-1360,1360-1500`, `index.html:90-147`, `src/styles.css:359-380,992-1085`, `src/strings.ts:30-120`, `README.md:9-32`.
Interfaces: extend `Mode` with `"read"`; add `mode-read`, `read-shutter`, processing sheet and failure sheet IDs in `index.html` (new elements). Read shares `TextReader`, but a manual shutter triggers page OCR after guide crop; no live OCR. `loopToken` and `ocrBusy` guard cancellation and mode switching. Reader state can hold one part and still in memory. Read requests high-resolution stream only on entry. Shutter occupies the Type/Pattern slot; Area hidden; mode buttons remain native. S2 stage/percent announcements and S5 cause-specific retry/retake/tips follow [design](32-read-design.md):135-247. Keep Type chooser code and Text auto-copy paths intact.
Test first: extend `scripts/screens.mjs:34-43,150-190` with a fake-camera label clip from Create `scripts/make-read-video.py` (new): verify Read mode/shutter, manual-only capture, cancel, failure, retry, no Text/Barcode regression. For a focused repeatable check, also add `tests/read-flow.test.ts` (new) if the state transition can be isolated without a test hook; otherwise the public browser flow is the test boundary.
Done when: `rtk npm test`, `rtk npm run build`, and `rtk proxy env PLAYWRIGHT_MODULE=/home/mark/.npm/_npx/420ff84f11983ee5/node_modules/playwright/index.mjs node scripts/screens.mjs` pass with S1/S2/S5 assertions. Expected only.

T8 | Paragraph reader, text size and Copy | blocked by: T7, T4
Files: Modify `src/main.ts:245-290,389-527,950-1030`, `index.html:165-210`, `src/styles.css:23-75,914-940,1512-1555`, `src/strings.ts:30-120`, `DESIGN.md:8-23,123-155`, `README.md:9-32`.
Interfaces: new reader `main` and IDs in `index.html` (new elements); render `ReadDocument` using `textContent` in semantic h1/h2/p/ol. Use `readText()` for Copy, existing `copyText()` (`src/main.ts:280-289`), and manual-select fallback on failure. Size `data-size="1".."5"`, default 2, key `read-size-v1`; 20/24/30/36/44px in rem, anchored scroll position. Stop camera while reader opens; restore on Done. Reader shows closing safety note. Keep no-photo History entry state possible for T14.
Test first: extend browser assertions in `scripts/screens.mjs` for paragraph, focus on h1, 24px default, larger/smaller bounds, no horizontal scroll at 320px/400%, copy success/failure, DOM text escaping. Add focused unit tests for size validation only if extracted to pure logic.
Done when: `rtk npm test`, `rtk npm run build`, and the T7 screenshot command pass with S3 paragraph states. Expected only.

T9 | Step and nutrition rendering | blocked by: T2, T8
Files: Modify `src/main.ts:950-1030` (reader rendering introduced in T8), `src/styles.css:23-75,1512-1555`, `src/strings.ts:30-120`, `DESIGN.md:23-75,123-155`.
Interfaces: `ReadBlock` variants from T1/T2 render as printed `<ol><li value>`, `<table><caption><th scope>`, and stacked rows at narrow/large text. Three cell states use raw marked `unclear`, `not read`, or confirmed text. No guessed/corrected cell. Summary banner counts unclear; table layout fallback shows plain text and its banner. Explicit ARIA roles only if stacked-table VoiceOver testing shows native semantics lost.
Test first: extend `scripts/screens.mjs` fake label to assert printed `1, 2, 2, 4`, order note, semantic headers, uncertainty wording, fallback, 320px and 400% reflow, grayscale state cues. Unit tests from T1/T2 remain parser proof.
Done when: `rtk npm test`, `rtk npm run build`, and the T7 screenshot command pass. Expected only.

T10 | Live hints, gates and Add more | blocked by: T7, T8
Files: Create `src/read-quality.ts` (new), `tests/read-quality.test.ts` (new); Modify `src/main.ts:474-527,577-618,1294-1360` and Read flow from T7, `src/strings.ts:30-120`, `README.md:9-32`.
Interfaces: `assessFrame(pixels: Uint8ClampedArray, width: number, height: number): "blur" | "glare" | "dark" | "ready"`; `assessRead(blocks: readonly OcrBlock[]): "none" | "small" | "unclear" | "ok"`. Sample 320px every ~300ms without OCR, throttle spoken hint changes to >=4 s, never disable shutter. Post-capture failure sheet uses no words/median word height/low-confidence majority. `Add more` appends a new `ReadPart` under `Part n`; remove only exact lines matching previous part's last five. `Retake part n` removes only last part. Swap mode switch to Back to text during Add more; stop speech before transitions.
Test first: `tests/read-quality.test.ts` with planted blur/glare/dark/clean frames and post-capture failures; browser test for part append, exact overlap removal, Retake, cancel, focus and unsaved 2+ parts Done confirmation. Thresholds remain tuneable only by real-photo evidence.
Done when: `rtk node --test tests/read-quality.test.ts`, `rtk npm test`, `rtk npm run build`, and the T7 screenshot command pass. Expected only.

T11 | Photo check linked to uncertain words/cells | blocked by: T9
Files: Modify reader code in `src/main.ts` (introduced T8/T9), `index.html` reader section (introduced T8), `src/styles.css` reader section (introduced T8), `src/strings.ts:30-120`.
Interfaces: memory-only still plus OCR-to-still bbox map from T6; Photo toggle, pinned/split pane, pinch/pan, `Check on photo` on uncertain items, `Previous unclear`/`Next unclear` and 48px close. No photo controls for saved History entries; release the still on Done/Retake. Use `textContent`, never link OCR URLs.
Test first: browser checks for box outline at tapped uncertain value, ordered next/previous, portrait/landscape/wide pane, image `alt=""`, focus/keyboard controls, and no image persisted after Save.
Done when: `rtk npm run build` and the T7 screenshot command pass. Expected only; iPhone gesture and VoiceOver require T15.

T12 | Read aloud controller and sentence highlight | blocked by: T3, T8
Files: Create `src/speech.ts` (new), `tests/speech.test.ts` (new); Modify reader code in `src/main.ts` (T8), `index.html` reader dock (T8), `src/styles.css` reader section (T8), `src/strings.ts:30-120`.
Interfaces: `class ReadSpeech { start(units: readonly SpeechUnit[]): void; pause(): void; resume(): void; stop(): void }` with current-unit callback for highlight and status. One utterance per sentence from T3, table row per utterance. Stop on Done/Add more/Retake/page hidden/Photo on phones; handle no voices and utterance errors; fall back to cancel/resume from current sentence if pause fails on device. Do not rely on `boundary` events ([design](32-read-design.md):410-443).
Test first: `tests/speech.test.ts` with injected speech engine at public controller seam for start/pause/resume/stop, sentence advance, error and visibility interruption; browser checks for button labels, highlight and reduced-motion scroll.
Done when: `rtk node --test tests/speech.test.ts`, `rtk npm run build`, and the T7 screenshot command pass. Expected only; audio quality remains T15.

T13 | Offline service worker for app and OCR assets | blocked by: T7
Files: Create `src/sw.js` (new, service worker source), `tests/read-offline.test.ts` (new); Modify `src/main.ts` startup and OCR loading paths (`src/main.ts:1360-1396`), `vite.config.ts:32-78`, `README.md:58-78`. Generated output is `dist/sw.js` (new build artifact). Modify `index.html:5` and `public/_headers:2` **only if** the built preview reports a CSP violation; preserve strict same-origin policy.
Interfaces: Vite `generateBundle` (`vite.config.ts:65`) emits `sw.js` from `src/sw.js` with a content-derived version and scoped URLs from the output bundle plus `ocrFiles()` (`vite.config.ts:32-53`). The worker installs the shell, precaches OCR worker/core/lang when Text or Read first loads, and reports cache readiness for offline messaging. Cache only this app's scoped URLs. Atomic install; prompt `New version available, reload` after full new install; no mid-read swap. Avoid hardcoded `/` because Vite `base: "./"` (`vite.config.ts:76`). Fail visibly when offline and OCR assets are missing. Do not assume HTTP cache is offline proof.
Test first: `tests/read-offline.test.ts` or public browser test in `scripts/screens.mjs`: on `vite preview`, online first load + OCR, then browser offline, reload and Read/Copy; fresh cache offline shows the first-online-visit message; deploy version bump leaves active read intact and exposes reload prompt. Assert build manifest includes all emitted OCR variants and app chunks. Existing `public/_headers` is ignored by GitHub Pages (`README.md:78`).
Done when: `rtk npm run build`, `rtk npm test`, and the T7 screenshot command pass with online/offline/reload assertions under `vite preview`. Expected only; iPhone cache eviction remains T15.

T14 | Saved reads in merged History | blocked by: T4, T8
Files: Modify `src/main.ts:335-341,1109-1160,1160-1268` and reader code from T8, `index.html:175-215` History and reader dock, `src/styles.css` History/reader sections, `src/strings.ts:30-140`, `README.md:9-32,58-70`.
Interfaces: `ReadHistory` from T4, Save/Saved or Delete-from-History; merge `ScanHistory.entries` and `ReadHistory.entries` by time only in `renderHistory()`. Read row opens reader, scan row still copies. Mixed count and Clear all confirmation mention both. Clear both stores with honest failure reporting; do not show success if either removal fails. History reads have no photo. `updateHistoryEntryPoints()` counts both stores. Keep `scan-history-v1` unchanged (`src/history.ts:12-14`).
Test first: browser checks for save/reopen, no autosave, mixed order, row hint, Delete confirmation, mixed Clear all and storage failures. Storage unit cases remain in T4.
Done when: `rtk npm test`, `rtk npm run build`, and the T7 screenshot command pass. Expected only.

T15 | Screens, real-photo and device release gate | blocked by: T9-T14
Files: Modify `scripts/screens.mjs:34-43,150-190` and Create `scripts/make-read-video.py` (new) if T7 did not complete that clip; Create `tests/fixtures/read/` (new, own photos plus expected text/cell annotations only when available), `tests/read-photos.test.ts` (new), `docs/product-interface/33-read-plan.md` (Modify only the gate record after execution), `README.md:65-78`, `DESIGN.md` Read additions from [design](32-read-design.md):704-748.
Interfaces: no production API. The fake-camera label clip exercises R1-R3 and R6 in light/dark, phone/tablet/landscape and 320px/large text; include failure/cancel, photo pane and saved History. `scripts/screens.mjs` serves `vite preview` and checks CSP (`scripts/screens.mjs:1-31,72-84`). Keep new screenshots intentional and lead-owned git intact.
Test first: planted synthetic OCR errors (`32g`, `1079`, `509`) plus clean NIP control, then 20+ team-owned real iPhone photos covering NIPs, directions, curved/glossy packaging, with human transcription of every nutrition cell. Gate: **zero wrong values marked confirmed**; report confirmed/unclear/not-read counts and OCR latency. If most cells are unclear, pause release and raise D1 with the lead ([architecture](31-read-architecture.md):246). Do not hold T1-T14 for absent photos.
Done when: `rtk npm test`, `rtk npm run build`, and `rtk proxy env PLAYWRIGHT_MODULE=/home/mark/.npm/_npx/420ff84f11983ee5/node_modules/playwright/index.mjs node scripts/screens.mjs` pass; then real iPhone iOS 17 and 18.4+ checks pass for capture resolution/latency/fallback, guide mapping, pinch/torch, OCR time/memory, airplane-mode reload, VoiceOver table semantics, 200%/400% text, speech pause/VoiceOver interaction, and focus from S1 through S6. Android TalkBack is secondary. Record measured results, OS versions, photo fixtures and remaining failures in this plan before release. Expected only; no device run this session.

Parallelism: T2/T3/T4/T5 may run after T1 on disjoint files; T6 can run alongside T1. T9/T10/T12/T13/T14 branch from their listed blockers but all touch `src/main.ts` or `src/strings.ts`, so execute their integrations sequentially. T11 follows T9. T15 follows all.

## Reuse and frozen items

- Reuse `TextReader` lazy self-hosted worker (`src/ocr.ts:21-119`), grayscale preprocessing (`src/ocr-preprocess.ts:1`), guide crop and zoom (`src/main.ts:1047-1093,1410-1425`), and camera generation guard (`src/camera.ts:54-108`). Confidence HIGH.
- Reuse `copyText()` (`src/main.ts:280`), existing live regions (`index.html:70,139`), `ScanHistory` without changing its key or cap (`src/history.ts:12-14,41-60`), History rows (`src/main.ts:1121-1160`), and screenshot preview harness (`scripts/screens.mjs:72-84`). Confidence HIGH.
- Standard DOM `speechSynthesis`, `navigator.share`, `navigator.serviceWorker` and Cache API avoid runtime dependencies; verify on target devices. Tesseract output/rectangle/PSM types are verified against local 7.0.0 source above. Confidence MED for device behaviour.
- Out of scope: cloud, dewarping, stitching, other languages, new high-contrast theme, speech speed, photo persistence, changed SEO copy, new runtime packages ([architecture](31-read-architecture.md):22, [design](32-read-design.md):710,824).

## Remaining findings and risks

- F1 | MED | `src/ocr.ts:103-119` | Shared worker has mutable PSM; T5 must serialize calls and reset PSM for Text. Fixed in T5 plan.
- F2 | MED | `src/main.ts:389-440` | Camera start currently loads barcode detector even for Read; T7 must keep Read usable when barcode assets fail. Fixed in T7 plan.
- F3 | MED | `src/history.ts:60-105` | Scan storage swallows write errors; Read Save needs an explicit persistence result. Fixed in T4/T14 plan.
- F4 | MED | `docs/product-interface/31-read-architecture.md:139` | 10% ratio tolerance is provisional; real-photo false confirmations could force parser review. T15 release gate controls risk.
- F5 | MED | `docs/product-interface/32-read-design.md:493-513` | Responsive table semantics and speech pause need real device checks. T15 controls risk.
- F6 | LOW | `docs/product-interface/32-read-design.md:710` | SEO copy remains unchanged pending separate approval. No requirement gap.
- Remaining HIGH findings: none. Requirement gaps: none.

## Unverified

- No code, test, build, preview, screenshot or device command ran. All task commands and outcomes are proposed. The documented `rtk proxy` wrapper is confirmed by the session RTK instructions; the Playwright module path is session-provided, not checked on disk.
- No real iPhone label photos are available. OCR usefulness, confirmed-cell error rate, quality thresholds, iOS capture resolution, Safari photo mapping, voice behaviour and offline cache retention are unverified until T15.
- `src/styles.css` reader insertion points and `index.html` reader IDs do not exist yet; their task citations point to existing neighbouring sections. New test files, modules, `src/sw.js`, photo fixtures and fake-camera clip are marked Create.
- Primary source check: [Standard 1.2.8, authorised 30 April 2026 version](https://www.legislation.gov.au/F2015L00395/2026-04-30/2026-04-30/text/original/pdf#page=3), accessed 2026-12-10, confirms Australian NIP scope and required format. It does not prove the provisional 10% OCR validation tolerance; that remains a parser policy from the approved architecture.

Hand off: featurebuilder takes one task or this whole plan as its spec. Restore this file's gate record and verify git state before planning the next session. Do not commit or branch; the lead owns git.

## Scope change (user, 2026-12-10)

After the real-photo probe (26 iPhone photos in the git-excluded samplephotos/: 0 of 7 nutrition panels parsed into a table; shaded and inverted columns lost most numbers; flat paragraph text mostly readable), the user decided: "Just keep text only reading don't worry about tables etc."

- Dropped: nutrition detection and parsing (src/nutrition.ts and its tests), the PSM 4 table pass, NutritionTable blocks, T9 table rendering, T11 photo check of unclear cells, U5, and the zero-wrong-confirmed-values gate.
- Kept: T7 Read camera mode, T8 reader (paragraphs, headings, numbered steps rendered as printed text, size, Copy), T10 hints, failure and Add more, T12 read aloud, T13 offline service worker, T14 saved reads in History, T15 screens and device checks. Unclear words stay marked in the text.
- Build order: T7 (with the nutrition removal), T8, T12, T10, T14, T13, T15.
