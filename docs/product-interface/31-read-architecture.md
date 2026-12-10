# Read modes: architecture (full text and label reading)

Design only. No app code changed. Source brief: `30-read-brief.md` (questions 1-5, scenarios R1-R6). Session rules: `20-session.md`.

## 1. Frame

Designing a still-photo "Read" capability for scancopy that turns printed text, numbered directions and nutrition panels into large, speakable, real text, to meet (1) never inventing or silently altering a value, (2) accessibility for low-vision and screen-reader users, (3) on-device privacy and offline use, under the binding constraint of a static GitHub Pages site with a strict CSP, no server, no accounts and the tesseract.js 7.0.0 engine already shipped.

Quality attributes, ranked: correctness and honesty of output > accessibility > privacy/offline > latency (a few seconds per capture is acceptable; this is not a live loop) > download size > time-to-market.

Assumptions (any of these changing would change the design):

- A1 | Users are on iPhone Safari iOS 17+ first, Android Chrome second, as PRODUCT.md says. Older iPhones without ImageCapture must still work.
- A2 | English print only, Latin script. Other languages are out of scope for the first build.
- A3 | Scale is one person, one capture at a time; no server-side load exists.
- A4 | The product principle "no data leaves the device" stays the default. Any cloud path is an explicit, per-use, opt-in extension that the user approves separately.
- A5 | No new runtime dependency for the recommended path. A service worker (no library) is allowed as new app code.
- A6 | No photos stored. History stores text only.

## 2. Architecture

### 2.1 Answer to Q5 first, because it shapes everything: one new mode, "Read"

Mode switch becomes `Barcode | Text | Read`. Read covers both requests: "read all text" and "label reading". Label is not a separate mode: the structurer detects tables, steps and headings in any capture, so the user never has to guess the kind of label before pointing the camera.

Read is a separate mode, not a "Read all" option of Text, because its flow is different in kind:

| | Text (today) | Read (new) |
|---|---|---|
| Trigger | Automatic: live loop, 3 agreeing reads | Manual: tap a shutter, one still image |
| Region | Narrow guide band (1/4 default) | Whole frame, or a large guide |
| Output | One code string, auto-copied | Many blocks, a reader view, read aloud |
| Engine settings | PSM 6, small crop, 160 ms throttle | PSM 3 then PSM 4 on tables, full resolution |
| Result surface | Existing small result sheet | New full-screen reader |

Folding Read into Text would put a shutter, a reader and speech controls behind the Pattern control and would make Text's auto-accept semantics ambiguous. Naming: "Read" (short, verb, matches the job "read this for me"). The designer may test "Read text"; avoid "Label" as the mode name because R1 instructions and medicine leaflets are not labels.

### 2.2 Components

All new modules are pure TypeScript except where noted; pure modules get `node --test` coverage like `patterns.ts`.

| ID | Component | Responsibility | New or existing |
|---|---|---|---|
| C1 | `camera.ts` | Adds `capturePhoto()`: `ImageCapture.takePhoto()` when present, else a full-resolution video frame. Adds a Read-mode stream request at higher resolution. | Existing, extended |
| C2 | `read-quality.ts` | Live, cheap pre-capture hints from a 320 px downscaled frame every ~300 ms: sharpness (Laplacian variance), clipped highlights (glare), mean brightness. No OCR in the live loop. | New, pure |
| C3 | `ocr.ts` `TextReader` | Same lazily loaded worker. Adds `readPage(image, psm, rectangle?)` returning blocks, paragraphs, lines, words with bbox and confidence. PSM set per call with `setParameters`. | Existing, extended |
| C4 | `read-structure.ts` | Turns OCR layout into a document model: heading, paragraph, list (ordered), table, unreadable region. Joins wrapped lines, keeps numbered steps in order. | New, pure |
| C5 | `nutrition.ts` | Detects and parses a nutrition information panel into rows x columns, validates every value, marks each cell confirmed, uncertain or unread. | New, pure |
| C6 | Reader view (main.ts + strings.ts + CSS) | Full-screen result: real DOM headings, paragraphs, `<ol>`, `<table>` with `<th scope>`; text size steps; Read aloud; Copy; Share; Add more; Save. | New UI |
| C7 | `speech.ts` | Wraps `speechSynthesis`: one utterance per block, pause/resume/stop, table rows spoken as sentences, uncertain values spoken as "unclear". | New, thin |
| C8 | `read-history.ts` | Text-only saved reads under a new localStorage key, capped by count and size. | New, pure plus storage |
| C9 | Service worker `sw.js` | Precaches the app shell and the `ocr/` assets so R5 holds after first load. | New |
| C10 | (Optional, extension only) `cloud-read.ts` | Opt-in send of one capture to a vision model with the user's own key. Off by default. See section 9. | Deferred |

### 2.3 Data flow

```text
 Read mode live view
   video (Read stream: ideal 1920x1080 or higher)
      |  every ~300 ms, 320 px copy
      v
   C2 quality hints --> pill: "Move closer" / "Hold steady" / "Glare: tilt the pack" / "Too dark: try Light"
      |
   user taps Capture (shutter, 48px+, also Space/Enter)
      v
   C1 capturePhoto(): takePhoto() Blob  --or--  drawImage(video) at stream size
      v
   grayscale + contrast (existing ocr-preprocess.ts), cap long edge ~2600 px, no upscaling
      v
   C3 pass 1: PSM 3 (auto layout) whole image ----------------------------+
      v                                                                     |
   C5 table detector: lines with >= 2 number+unit tokens at aligned x       |
      |-- table found --> C3 pass 2: PSM 4 on that rectangle -> C5 parse    |
      v                                                                     |
   C4 structure: headings, paragraphs, ordered steps, table, unreadable  <--+
      v
   post-capture gate: median word height, share of words < 60 conf,
   any table cell uncertain  --> honest banner ("Some values unclear") or
                                 "Couldn't read this. Move closer and try again."
      v
   C6 reader view  --> C7 read aloud | Copy | Share | Add more (append capture) | Save -> C8
```

Data ownership: the camera frame and the still exist only in memory until the reader opens, then are released (the frozen still may stay visible as a thumbnail until the user leaves the reader). The document model is the only thing persisted, and only on Save or by the existing History rule (see 4.4).

## 3. Answers to brief questions

### Q1. Engine options and recommendation

Recommended: on-device tesseract.js 7.0.0, the engine already shipped, with new segmentation settings and a validation layer. Platform APIs are not usable; a cloud model is an optional opt-in extension (section 9).

| Option | Availability now | Accuracy on small/curved/glossy print | Speed on iPhone | Download | Privacy, cost, offline | Verdict |
|---|---|---|---|---|---|---|
| tesseract.js 7.0.0, eng best_int | Shipped; same worker, CSP unchanged | Good on flat, sharp, high-contrast print; poor on curved, glossy, low-contrast or text with x-height under ~20 px (measured below; size rule SUSPECTED). Tables need custom handling (tessdoc). Confidence is not a reliable error signal on degraded input (measured). | SUSPECTED 2 to 6 s per full still; desktop measured 0.7 s for a 2400x2300 page. | ~3.9 MB core + ~2.95 MB lang (already ~7 MB per README), no new bytes | All on device, free, offline once cached | Recommended |
| Shape Detection `TextDetector` | WICG Draft Community Group Report, "not on the W3C Standards Track"; absent from MDN browser-compat-data 8.1.12 | n/a | n/a | 0 | n/a | Reject: not shippable in Safari or Chrome stable (BCD has no entry) |
| iOS Live Text in Safari | User-level OS feature on images; no web API (unverified recollection) | High (OS model) | Fast | 0 | On device | Not callable from the page. Can be mentioned in Help as a fallback only. |
| PaddleOCR PP-OCRv5 mobile via onnxruntime-web | Community ports exist (ppu-paddle-ocr) | SUSPECTED better on photos and curved text than Tesseract; not measured here | Unknown on iPhone WASM | ~20 MB models (third-party figures disagree) plus onnxruntime-web | On device | Defer: new dependency, 3x download, unmeasured; revisit if R4 fails in device tests |
| Cloud vision model (Claude) | Claude API vision, CORS with `anthropic-dangerous-direct-browser-access` | Strongest on photos and tables, but the docs warn it "might hallucinate or make mistakes" on low-quality images | Network bound, several seconds | 0 | Image leaves device; API keeps inputs up to 30 days by default; paid per image; no offline | Optional extension only, section 9 |

Tesseract settings for Read:

- Pass 1, PSM 3 (fully automatic, no OSD): handles multi-column packs and separate panels. Measured: identical output to PSM 4 on clean steps; on a large page both ordered all 19 lines correctly.
- Pass 2, PSM 4 (single column of variable-sized text) on a detected table rectangle via the `rectangle` recognize option. Measured: on a blurred, half-size panel PSM 3 split the value columns into separate blocks (values listed after the labels, row pairing lost), while PSM 4 kept every nutrient on one line with its two values.
- Not PSM 6 (current Text setting): on the clean panel it dropped the "Sugars" and "Saturated" rows' layout and scored 74 mean confidence versus 87 for PSM 3/4. Not PSM 11 (sparse): fragments every cell into its own block.
- No upscaling: 2x Lanczos upscale of the clean panel lowered mean confidence (87 to 82) and produced worse cells. Keep `OCR_MAX_UPSCALE` out of the Read path; get pixels from the camera instead.
- `preserve_interword_spaces=1` for table passes so column gaps survive in line text; column assignment still uses word bboxes, not spaces.

### Q2. Capture flow

Recommended: still photo on tap, with live quality hints before the tap. No live OCR loop in Read.

- Why still, not live frames: Read output is long; a live loop would re-OCR 7 MB of work every frame, fight for the single worker, and produce flickering text a screen-reader user cannot follow. A still gives one stable result the user chose.
- Resolution: the current stream asks for ideal 1280x720, which gives small label text an x-height well under the ~20 px Tesseract guideline (SUSPECTED, secondhand). Read requests a higher stream (ideal 1920x1080, then read `getCapabilities()` to go higher where offered) and calls `ImageCapture.takePhoto()` where present. MDN browser-compat-data 8.1.12 lists `ImageCapture` and `takePhoto` in Safari iOS 18.4+ and Chrome Android 60+, and `grabFrame` in Safari iOS 26+. On iOS 17 to 18.3, fall back to drawing the current video frame. Actual still resolution on iPhone is SUSPECTED; verify on device.
- Re-negotiating the stream on entering Read is a `getUserMedia` restart; the existing `Camera.start()` generation guard already handles races. Pinch zoom, torch and the 1.5 s re-aim pause carry over.
- Pre-capture hints (C2), computed on a 320 px frame, no OCR: blur (low Laplacian variance) -> "Hold steady"; more than a set share of clipped pixels -> "Glare: tilt the pack or turn off Light"; low mean -> "Too dark: try Light". Thresholds need tuning on device photos (LOW confidence until measured). Hints are advice; the shutter is never disabled, so a user who knows better can still capture.
- Post-capture gate: from the OCR result, median word height under a threshold -> "Text is small: move closer or zoom, then capture again"; most words under 60 confidence or no words -> "Couldn't read this" with the same advice. This is how R4 ends honestly.
- Long labels: "Add more" captures another still and appends its blocks to the same reader document under a divider ("Part 2"). No image stitching (deferred; stitching curved, glossy surfaces is a research problem, and duplicate lines at overlaps are easier to handle as the user's own choice of framing). Duplicate-line removal across parts: drop an appended line only when it exactly matches one of the previous part's last 5 lines; never fuzzy-merge.
- Curved bottles: guidance is "rotate the bottle and capture each part" with Add more. Dewarping is deferred.

### Q3. Structure

C4, applied to pass-1 layout (blocks > paragraphs > lines > words, each with bbox and confidence):

- Reading order: Tesseract block order from PSM 3, then blocks sorted top-to-bottom within a column when bbox overlap shows a column layout. Measured on the composite page: order already correct.
- Paragraphs: join a paragraph's lines with spaces; join a trailing hyphen only when the next line starts lowercase. Lines that Tesseract split into separate paragraphs but sit within 1.5 line-heights and share a left edge are merged (measured: "Keep frozen ... Once thawed do" / "not refreeze" came back as two paragraphs).
- Headings: a short line (<= 6 words) that is all caps or whose line height exceeds the block median by 30%+, followed by body text. Rendered as `<h2>`/`<h3>`.
- Ordered steps: lines matching `^\s*(\d{1,2})[.)]\s` or `^Step \d+`. Consecutive matches form one `<ol>`; numbers come from the print, not from position, and a gap or repeat (1, 2, 2, 4) is shown as printed with a "check order" flag, not renumbered. Continuation lines attach to the open step. Measured: steps 1 to 3 came back in order at both clean and degraded quality.
- Low-confidence words: words under 60 (below the existing Text accept threshold of 60 for symbols) are kept, wrapped in a marked span (designer chooses the visual), exposed to screen readers via visually hidden text "unclear". A line where most words are low becomes an "unreadable" block that says so instead of showing noise. Measured: on a 35% scale panel PSM 6 returned garbage words like "Satrntea" at 41 mean confidence; this rule turns that into "This part was too small to read".

Nutrition panel (C5), the R2 core:

- Detection: a header match (`NUTRITION INFORMATION`, case-insensitive, OCR-tolerant) or 3+ lines whose label matches a known nutrient name and that carry numeric tokens. Australian/NZ panel layout is set by FSANZ Standard 1.2.8 (unverified recollection; designer and engineering confirm the row list).
- Grid: rows from pass-2 lines; columns by clustering word bbox x-centres against the header cells ("Per serve", "Per 100 g" / "Per 100 mL"). A value is assigned to a column only by position, never by order.
- Cell grammar: `number [space] unit`, units allowed per row (Energy: kJ or Cal; Sodium, Potassium: mg; others: g). A token that fails the grammar is uncertain, not repaired.
- Measured failure that drives this design: tesseract.js best_int on a clean synthetic panel read `3.2 g` as `32g` (conf 61), `1.5 g` as `159g` (conf 37), `10.7 g` as `10.79` (conf 43), `4.5 g` as `45¢g` (conf 28). On a blurred half-size copy it read `10.7 g` as `1079` at conf 82 and `5.0 g` as `509` at conf 91. So confidence alone cannot guarantee "never invents a number"; high-confidence wrong values occur.
- Validation per cell, each must pass for "confirmed":
  1. word confidence >= 70 (the existing Text accept threshold);
  2. grammar: number plus an allowed unit for the row;
  3. cross-column check: per 100 g ~= per serve x 100 / serving size, within label rounding tolerance (tolerance TBD from FSANZ rounding rules; start at +/-10% or one unit of the last printed digit, whichever is larger). `1079` vs serve `329` fails both grammar and ratio;
  4. hierarchy: Saturated <= Fat total, Sugars <= Carbohydrate, any value per 100 g <= 100 g (except Energy and mg rows).
- States: confirmed, uncertain (shown with its raw OCR text and a marker, spoken as "unclear, check the pack"), unread (empty cell labelled "not read"). The parser never computes a missing value from the other column and never shows a corrected number as confirmed. A unit-misread repair candidate (`3.29` -> `3.2 g`) may be shown only as "uncertain, possibly 3.2 g" when the cross-column check supports it; designer decides whether to show candidates at all. Recommended default: do not show candidates in the first build.
- Servings per package and Serving size are parsed as key-value lines above the grid with the same states.
- If the grid cannot be built (fewer than 2 aligned columns), fall back to plain paragraphs of the panel text with a banner "Couldn't read the table layout"; never a guessed table.

### Q4. Output

- Reader view (C6): full-screen, scrollable, real DOM text. Semantic `h2`/`p`/`ol`/`table` with `caption`, `th scope="col"` and `scope="row"`. No canvas text, no image of text. The still thumbnail, if shown, is decorative (`alt=""`) with a "Show photo" toggle for sighted checking.
- Text size: 4 to 5 steps implemented as a class or `data-size` attribute on the reader root mapped to CSS custom properties in the stylesheet (session rule: no inline styles). Remember the step in localStorage. Respect browser text zoom and iOS Dynamic Type via `rem` (iOS honours `-apple-system-body` font; designer to decide, SUSPECTED behaviour). Tables reflow to a stacked row layout at large sizes so nothing scrolls horizontally.
- Read aloud (C7): `speechSynthesis` is Baseline widely available (MDN), Safari iOS 7+ per BCD; `pause`, `boundary` event and `SpeechSynthesisVoice.localService` are also listed for Safari iOS 7+. One utterance per block so Pause/Resume and "current block" highlight work; start only from a tap (iOS gesture requirement SUSPECTED). Prefer a voice with `localService === true` and matching `lang` for offline. Tables are spoken row by row: "Energy. Per serve, 480 kilojoules. Per 100 grams, 1600 kilojoules." Units expanded from a small map. Uncertain cells are spoken as "unclear". Speech must not talk over VoiceOver: announce that VoiceOver users can also read the text directly; the Read aloud control stays available.
- Copy: plain text. Headings as lines, steps as `1. ...`, table rows as `Energy: 480 kJ per serve, 1600 kJ per 100 g`, uncertain values suffixed ` (unclear)`. Uses the existing `copyText` with confirmed-write messaging ("Copied" only after success).
- Share: `navigator.share({ text })` (Safari iOS 12.2+ per BCD), same plain text. Hidden when unsupported.
- History (C8): Read results are not auto-saved like codes (long, possibly personal text such as medicine leaflets). A Save action stores them. New key `read-history-v1` (separate from `scan-history-v1`, so existing History parsing and its 50-entry cap are untouched): stores the document model as JSON (block kinds, text, table cells with state), a title (first heading or first 40 characters), time, and part count. No image. Cap 20 entries and 32 KB per entry (truncate with a "truncated" flag shown in the UI). History list shows Read entries with a "Read" tag; tapping reopens the reader, not a copy. Storage failure follows the existing "not available on this device" rule.

## 4. Scenario mapping (R1-R6)

| ID | How the design meets it | Residual risk |
|---|---|---|
| R1 paragraph on a box | Still capture at higher resolution, PSM 3, paragraph joiner, reader view with size steps, Copy, Read aloud. Measured: clean and degraded instruction text read word-perfect apart from one stray leading quote mark. | Real photos with perspective, curvature and glare unmeasured. MED |
| R2 Australian NIP | Table detector + PSM 4 pass + grid by bbox + 4-part validation + three cell states; fallback to plain text when no grid. Never computes or silently repairs a value. | Measured decimal and unit misreads are frequent; many cells will show as uncertain on real packs. Honest but possibly frustrating. Accuracy improvement path: PaddleOCR or cloud extension. MED-LOW for usefulness, HIGH for "never invents" (by construction) |
| R3 numbered steps | Ordered-list detection from printed numbers, continuation lines, order flags. Measured: steps 1 to 3 in order at both qualities. | Steps split across columns or Add more parts; numerals in icons. MED |
| R4 curved/glossy small print | Live hints (steady, glare, dark), Light, pinch zoom, post-capture size and confidence gate, "Couldn't read this" with advice, Add more per bottle side. Measured: at 35% scale the engine returned noise at 41-59 confidence; the gate turns that into a plain failure message. | Tesseract will fail often on these; the design meets "says plainly it could not read it", not "always reads it". Hint thresholds unmeasured. MED |
| R5 offline after first load | Engine and speech voices are on device. Requires C9 service worker: the site has no service worker today and `public/_headers` is a Netlify/Cloudflare convention that GitHub Pages does not apply (SUSPECTED; GitHub Pages sets its own short cache lifetime). tesseract.js caches lang data in IndexedDB, but the worker, core WASM and app bundle would be refetched. | Without C9, R5 fails. Service worker adds update/staleness risk (section 6). HIGH that C9 is needed |
| R6 screen reader and large text | Shutter is a real button with a name; quality hints and results announced via the existing live region; result is semantic HTML; table headers scoped; uncertain words carry hidden "unclear" text; size steps plus browser zoom; no information by colour alone. | VoiceOver behaviour with long reader content and simultaneous speechSynthesis unverified on device. MED |

## 5. Decision log

| ID | Decision | Why | Alternatives rejected | Rules out / revisit if |
|---|---|---|---|---|
| D1 | Engine: keep tesseract.js 7.0.0 for Read | Already shipped, offline, no new bytes, CSP unchanged | TextDetector (not shipped, not standards track); PaddleOCR web (new dep, ~3x download, unmeasured); cloud default (breaks privacy principle) | Revisit if device tests show R1 or R4 failing on most real packs. Reversible: C3 is the seam |
| D2 | New mode "Read"; label reading is automatic structure inside it | One capture flow; users cannot pre-classify a pack; Text flow differs in kind | Read as a Text option (mixes live auto-accept with shutter); separate Label mode (forces a wrong guess for mixed packs) | Rules out a fourth mode. Revisit if users ask for nutrition-only quick view |
| D3 | Still capture with live hints, no live OCR in Read | Stable result, one worker, accessible | Live continuous OCR of whole frame (cost, flicker, worker contention) | Revisit if takePhoto proves slow or blocks preview on iPhone |
| D4 | Two-pass OCR: PSM 3 page, PSM 4 table rectangle | Measured: PSM 4 keeps table rows; PSM 3 handles columns | Single PSM 4 (merges side-by-side columns); PSM 6 (worse on table); PSM 11 (fragments) | Doubles OCR time on pages with tables. Revisit with real photos |
| D5 | Validation layer decides cell state; confidence is one input, not the gate | Measured high-confidence wrong numbers | Confidence-only threshold | One-way door for user trust: "confirmed" must stay conservative |
| D6 | Never compute or silently repair values | Brief R2: never invent a number | Auto-correct `9` to `g`, fill from ratio | Users see more "unclear" cells |
| D7 | Separate Read history key, save on demand, text only, 20 x 32 KB | Keeps `scan-history-v1` contract; leaflet text can be personal; localStorage quota | Auto-save into existing History; storing photos | Rules out reopening the photo later. Data model is a one-way-ish door: version the key |
| D8 | Service worker for offline | R5 cannot be met by HTTP cache on GitHub Pages (SUSPECTED) | Rely on browser cache; IndexedDB-only for lang data | New operability cost. Revisit if the host changes to one that honours `_headers` (still not offline) |
| D9 | Cloud model only as opt-in extension, user's own key, per capture | Privacy principle, no server to hold a key, cost on user | Bundled shared key (would leak in browser, abuse); proxy server (violates static hosting) | Needs CSP `connect-src` change. Revisit only with explicit user approval |

## 6. Failure modes, consistency, security

- F1 | OCR assets fail to load: reuse Text's load state and retry; Read shows the same "Text scanner didn't load" with Try again. Barcode keeps working.
- F2 | Worker crashes mid-read (memory on a large still on older iPhones, SUSPECTED): catch, `reader.reset()`, show "Couldn't read this. Try again", keep the still so retry does not need a new capture. Cap still long edge (~2600 px) to bound memory.
- F3 | takePhoto rejects or hangs: timeout (~3 s), fall back to video frame capture. Never leave the shutter dead.
- F4 | Stream re-negotiation for higher resolution fails (OverconstrainedError): retry with the existing 1280x720 request; Read still works with smaller text guidance.
- F5 | OCR returns garbage with high confidence: validation (D5) and "unreadable" blocks catch most table cases; free text cannot be validated, so the reader says "Check against the pack for anything important" for medicine and allergen contexts (designer to place this; LOW confidence that users read it).
- F6 | Text and Read share one tesseract worker: switching mode while a Read is in flight cancels by token like `loopToken`; Text resets PSM to 6 on resume. The worker's parameters are global state; set PSM on every call, never rely on prior state.
- F7 | speechSynthesis has no voices or is cancelled by the OS (page hidden, call): stop cleanly, reset controls, announce "Reading stopped".
- F8 | localStorage full: Save fails with the existing storage message; reader stays open.
- F9 | Service worker serves a stale app after deploy: versioned precache name from the build, `skipWaiting` only after the new worker installs fully, and a "New version available, reload" prompt rather than silent swap mid-read.
- Consistency: single device, single user, no sync. History is last-write-wins in one tab; two tabs may overwrite each other's Read history (accepted, as today).
- Security: no new trust boundary in the recommended path. OCR text is untrusted input: render with `textContent`, never `innerHTML`; URLs in read text are not linked (matches the barcode rule). CSP unchanged for D1 to D8; service worker registration is same-origin and fits `worker-src 'self'` (SUSPECTED that `worker-src` governs service workers in all target browsers; verify).

## 7. Cost and operability

- No server, no running cost for the recommended path. Hosting unchanged.
- Bytes: no new OCR bytes. New app code is small (pure modules). Service worker precache adds ~7 MB of OCR assets on first use of Text or Read (precache lazily on first OCR use, not on first visit, so Barcode-only users do not download 7 MB).
- Observability: none remote (no analytics by principle). Engineering relies on `node --test` fixtures and a device test protocol: a fixed set of 20+ real photos (NIPs, cooking directions, curved bottle, glossy pack) checked into `tests/fixtures/` as text expectations, run through tesseract.js in Node exactly as measured here. Photos must be the team's own, not third-party packaging scans with rights issues.
- Deploy and recovery: same GitHub Pages flow; service worker versioning per F9; a kill switch is shipping a no-op service worker that unregisters itself.

## 8. Build sequence

1. Riskiest assumption first, no UI: build `read-structure.ts` and `nutrition.ts` against Node OCR of 20+ real photos taken on an iPhone (stills from the Camera app, then from a test page using takePhoto). Measure per-cell confirmed/uncertain/wrong rates. Exit criterion: zero wrong values marked confirmed. If most cells end uncertain, raise D1 for review before UI work.
2. Device spike on iPhone (iOS 17 and 18.4+): stream resolution via `getCapabilities`, `takePhoto` resolution and latency, OCR time and memory on a full still, speechSynthesis offline voices. One throwaway page.
3. Read mode with plain paragraphs only (R1, R6), Copy, size steps, Read aloud.
4. Steps (R3) and nutrition table (R2) rendering with cell states.
5. Quality hints and post-capture gate (R4), Add more.
6. Service worker (R5); also benefits Text mode.
7. Saved reads (C8).
Deferred: stitching, dewarping, other languages, PaddleOCR, cloud extension.

## 9. Optional extension (clearly opt-in): cloud vision read

Offer only if the user approves weakening "no data leaves the device" for an explicit per-capture choice.

- Shape: in the reader, after an on-device result, a secondary action "Read again with cloud AI" appears when (a) the user has enabled it in settings and (b) pasted their own Anthropic API key. Each use shows what is sent ("This photo goes to Anthropic") and needs a tap. Never automatic, never default.
- Call: browser `fetch` to the Messages API with the `anthropic-dangerous-direct-browser-access: true` header (third-party sources confirm this enables CORS; official page not fetched, verify). Model: `claude-haiku-5-5` for cost or `claude-opus-5-5` for accuracy; choice to be measured. Request structured JSON (blocks, table cells with a per-cell "legible: yes/no") via structured outputs.
- Cost, from Claude vision docs (accessed 2026-12-10): image tokens = ceil(w/28) x ceil(h/28), capped at 4,784 tokens (2,576 px long edge) on Claude 4.7+ models; Opus 5.5 at $4 per million input tokens gives ~$0.019 per max-size image plus output; Haiku 5.5 at $0.10 per million gives ~$0.0005 (prices from the claude-api skill's cached table dated 2026-11-03, verify on the pricing page).
- Privacy: the API keeps inputs and outputs up to 30 days by default (Anthropic privacy centre, accessed 2026-12-10); vision docs state Anthropic does not use uploaded images for training. Images of medicine labels may be health information; the consent text must say so.
- Honesty: the docs warn the model "might hallucinate or make mistakes when interpreting low-quality ... or very small images". Cloud results go through the same C5 validation; a cloud value that fails validation is shown uncertain. Show which engine produced the result.
- Costs to the design: CSP `connect-src` must add `https://api.anthropic.com` (finding-driven change, needs lead approval); key in localStorage is readable by any script that runs in the page, so CSP strictness becomes load-bearing; PRODUCT.md and README privacy text must change; no offline.
- Recommendation: do not build in the first release. Revisit after step 1 of the build sequence if on-device R2/R4 results are unusable.

## 10. Verify against docs and hand-offs

- V1 | iPhone `takePhoto()` actual resolution, latency, and effect on preview/torch (device test).
- V2 | iPhone `getUserMedia` max stream resolution via `getCapabilities()` on iOS 17, 18, 26.
- V3 | GitHub Pages cache headers for `ocr/` assets; confirm `_headers` is ignored there.
- V4 | iOS speechSynthesis: gesture requirement, offline voice availability, interaction with VoiceOver.
- V5 | FSANZ Standard 1.2.8 NIP rows, units, rounding rules (for validation tolerance).
- V6 | Anthropic CORS header and current pricing pages, if the extension is approved.
- Hand-offs: UI/UX designer (reader layout, cell-state visuals, size steps, shutter and hint placement, Read naming); accessibility review of reader and speech; engineering for C1-C9; security review only if the cloud extension proceeds (key storage, CSP change).

## Local measurements (exactly what was run)

Run on 2026-12-10, desktop Linux, Intel i7-13700K, Node v22.19.0, tesseract.js 7.0.0 from the project's `node_modules`, `@tesseract.js-data/eng` 4.0.0_best_int, OEM 1, `user_defined_dpi=300`, `preserve_interword_spaces=1`. Images generated with Pillow 11.1.0 and DejaVu Sans: a synthetic Australian-style NIP (900x620), cooking directions with numbered steps (900x520), each also at 50% scale with Gaussian blur 0.8 and contrast 0.5, the NIP at 35% scale (315x217), the NIP at 2x Lanczos upscale, and a 2400x2300 composite of both at 2x. Scripts and images: `/tmp/claude-1000/s/203469869967/scratchpad/` (`gen.py`, `run.mjs`, `words.mjs`, `time.mjs`). Synthetic print is easier than real photos; these results are an upper bound, not iPhone evidence.

Observed:

- Steps: PSM 3/4/6 all returned every line in order; 95 mean confidence clean, 90 degraded; one stray leading quote at degraded.
- NIP clean, PSM 4 word confidences: `32g`(61) for 3.2 g, `159g`(37) for 1.5 g, `10.79`(43) for 10.7 g, `67.049`(40) for 67.0 g, `45¢g`(28) for 4.5 g; Energy and Sodium rows correct at 81-96.
- NIP degraded, PSM 4: `1079`(82), `509`(91), `67.09`(92), `329`(89): wrong values at high confidence.
- NIP degraded, PSM 3: value columns separated from labels into later blocks; PSM 4 kept rows.
- NIP 35%: noise at 41-59 mean confidence under every PSM.
- 2x upscale: mean confidence 87 -> 82, cells not improved.
- Composite 2400x2300: PSM 3 768 ms, PSM 4 672 ms, mean confidence 90; Protein `3.29`, Fat `1.5¢`, Sugars `4.59`, others correct.

## Sources (accessed 2026-12-10)

- MDN browser-compat-data 8.1.12 (timestamp 2026-12-03), `data.json` via unpkg: ImageCapture, takePhoto, grabFrame, SpeechSynthesis, SpeechSynthesisVoice.localService, Navigator.share, MediaStreamTrack.getCapabilities, OffscreenCanvas; TextDetector absent.
- MDN SpeechSynthesis: https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis (Baseline widely available since September 2018).
- WICG Text Detection: https://wicg.github.io/shape-detection-api/text.html (Draft Community Group Report, not on W3C Standards Track).
- Tesseract ImproveQuality: https://github.com/tesseract-ocr/tessdoc/blob/main/ImproveQuality.md (PSM list, 300 dpi, table limitations, binarisation).
- tesseract.js 7.0.0 local source: `node_modules/tesseract.js/src/index.d.ts` (OutputFormats blocks/layoutBlocks, RecognizeOptions rectangle), `src/constants/PSM.js`.
- Claude vision docs: https://platform.claude.com/docs/en/build-with-claude/vision (token formula, 4,784-token cap, limitations, no training on images).
- Anthropic privacy centre: https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data (30-day default deletion).
- Secondary, used only to locate: Simon Willison, 2024-08-23, on `anthropic-dangerous-direct-browser-access`; iDigBio wiki citing a 20 px x-height guideline; oar-ocr docs for PP-OCRv5 mobile model sizes.

## Unverified

- SUSPECTED: iPhone OCR time of 2 to 6 s per still (scaled from desktop; not measured on device).
- SUSPECTED: Tesseract best accuracy at x-height >= ~20 px (secondhand source only).
- SUSPECTED: GitHub Pages ignores `public/_headers` and uses a short cache lifetime, so R5 needs a service worker.
- SUSPECTED: `worker-src 'self'` covers service worker registration in Safari and Chrome without CSP change.
- SUSPECTED: iOS speechSynthesis needs a user gesture to start and has offline local voices; behaviour alongside VoiceOver.
- SUSPECTED: takePhoto on iPhone returns full sensor resolution without breaking the live preview or torch.
- SUSPECTED: worker memory limits on older iPhones with a ~2600 px still.
- SUSPECTED: PaddleOCR mobile would read curved and glossy print better than Tesseract; model sizes from third-party pages that disagree.
- Unverified recollection: iOS Live Text works on images in Safari but has no web API; FSANZ Standard 1.2.8 governs the NIP format.
- Not verified from Anthropic's own page: the `anthropic-dangerous-direct-browser-access` header; model prices come from a skill table cached 2026-11-03.
- Checks not run: any real-photo OCR, any iPhone or Android device test, Playwright screens (no UI exists), quality-hint thresholds, PSM choice on real multi-column packs.
