# Barcode mode: code type lock and code chooser: interface design

Inputs: `21-code-choice-brief.md` (decisions 1 to 4, scenarios C1 to C10),
`20-session.md`, `DESIGN.md`, `PRODUCT.md`, `index.html`, `src/styles.css`,
`src/strings.ts`, the barcode `tick`, `onDetected`, `showResult`, and
`scanAgain` paths in `src/main.ts`, and `screens/02-scanning-dark.png`.

## 1. Design read

Designing: Barcode-mode type lock and multi-code chooser for one-handed phone
users copying one code from a label that carries several, vibe quiet and
direct, on mobile web (iPhone Safari first, Android Chrome, iPad, desktop
webcam), design system locked `DESIGN.md`.

- R1 | Mode: targeted refinement, Operate. Barcode mode only; Text mode,
  the result sheet, History, Area, Zoom, and Light keep their behaviour.
  Confidence HIGH: brief decision 4 and fixed session rules.
- R2 | VARIANCE 2: reuse the centered camera layout and existing
  components. Confidence HIGH: locked system.
- R3 | DENSITY 3: one new control on the camera screen, one new sheet that
  appears only when a frame holds 2 or more distinct codes. Confidence MED:
  fits the one-handed job; not user-tested.
- R4 | MOTION 2: existing `dur-fast` and `dur-base` only; no new animation.
  Confidence HIGH: locked tokens.
- R5 | Real material: the frozen camera frame, detector corner points,
  format names (`formatName`), decoded values, the `cam-lock` outline, the
  value label, History rows, the Pattern control slot. Absent: usage data on
  how often labels carry several codes, real egg carton or shipping label
  photos for testing, device measurements of detector rebuild cost.
  Confidence HIGH: what the repo supplies.
- R6 | Idea: skipped as a page exercise (Operate refinement). The existing
  idea carries over: the outline on the frozen frame shows which code was
  read; here every candidate gets that outline plus a printed number, and
  the number links frame and list. Confidence HIGH: extends `DESIGN.md`
  System idea without a new device.

Assumptions stated instead of questions:

- A1 | Numbering order is distance from the guide center, nearest first, so
  choice 1 is the code today's rule would have picked.
- A2 | Detector strategy is the developer's call (decision 1). The interface
  does not depend on it: no string or state needs to know whether excluded
  codes were seen. Design preference: a detector per format set, because a
  QR-only or linear-only decoder does less work per frame and cannot return
  an excluded format at all; fall back to a result filter when a rebuild
  fails or is slow on the platform. Confidence MED: performance unmeasured.
- A3 | Internal stored values: `all`, `linear`, `qr` under localStorage key
  `code-type-v1` (matches `scan-area-v1`, `scan-history-v1`). `linear`
  avoids a clash with the mode name `barcode`. Visible label stays
  "Barcode" per decision 1.

## 2. Information architecture and flow

- F1 | Camera (Barcode) answers: "Which codes will be read, and where do I
  aim?" The Type control states the lock; the status pill repeats it while
  scanning. Confidence MED.
- F2 | Chooser answers: "Which of these codes do I want?" Data: number,
  format name, value per distinct code inside the guide region.
  Confidence HIGH: decision 2.
- F3 | Result, History: unchanged. A pick enters the existing result flow.

Flow, Barcode mode:

```text
Scanning (Type T, Area A)
  |  detect with formats(T); drop ignored values; keep codes whose
  |  center is inside the guide (whole frame at 1/1); merge same rawValue
  |
  +-- 0 codes ------------> keep scanning (hint after 8 s)
  +-- 1 code -------------> today's flow: freeze, outline, beep, copy,
  |                          History, result sheet                 (C6, C8)
  +-- 2+ distinct codes --> freeze, outline + number every code, beep,
                             vibrate, open Chooser                  (C1)
                               |
                               +-- tap row n or marker n --> redraw frame
                               |     with outline n only, copy (inside the
                               |     tap), add n to History, result sheet
                               |                                (C1, C2)
                               +-- Scan again / Escape --> close, nothing
                                     copied or saved, "Get ready" 1.5 s,
                                     resume                         (C3)
```

- F4 | Type change: tap cycles All, Barcode, QR, All. Each change saves,
  announces, and pauses detection 1.5 s with "Get ready", exactly as Area
  does. Confidence HIGH: mirrors an existing, accepted control.
- F5 | Rescan cooldown: today `scanAgain` ignores the last value for
  `RESCAN_COOLDOWN_MS` (2000). After a chooser pick or a chooser dismissal,
  ignore every value that was listed in the chooser for the same cooldown.
  Without this, Scan again after picking the EAN-13 auto-reads the QR still
  in view 1.5 s later, and dismissing reopens the chooser at once.
  Confidence HIGH: follows from the current `tick` filter.
- F6 | Ignored values are removed before the distinct count, so a pick
  followed by a cooldown never produces a one-item chooser.
- F7 | Same rawValue twice in a frame (decision 3): one entry; its outline,
  number position, and format come from the instance nearest the guide
  center. This holds even if the two instances have different formats.
  Confidence MED: rare case, simplest honest rule.
- F8 | No upper limit on entries. The list scrolls inside the sheet; every
  entry gets a marker. Confidence MED.

## 3. Design spec

### 3.1 Type control

Placement: the mode row, above the Barcode | Text switch, in the slot the
Pattern control fills in Text mode. It is the same component
(`.pattern-ctrl`: full width within the 320px cap, 48px min height,
camera-chrome fill, white `type-body` 600, centered). Barcode mode shows
Type; Text mode shows Pattern; never both.

Why here and not the camera bar (confidence MED):

- The camera bar already holds up to four 64px controls with 32px gaps
  (352px), close to the 358px available on a 390px phone and over the 343px
  on a 375px phone. A fifth control does not fit without changing the bar.
- Both modes now carry one "what to look for" control in the same slot, so
  the guide band keeps the same height when switching modes.
- The lock stays visible as words, which guards the main failure: a user
  forgets a lock and thinks the scanner is broken.

```text
Barcode mode, portrait 390 x 844
+------------------------------------+
|        ( Point at a QR code )      |  status pill
|                                    |
|      +----------------------+      |
|      |                      |      |  guide (band now matches Text mode)
|      |                      |      |
|      +----------------------+      |
|                                    |
|  [         Type: QR          ]     |  Type control (48px)
|  [ ##Barcode## |    Text     ]     |  mode switch
|      History     Area 1/1          |  camera bar
+------------------------------------+
```

States:

| State | Visual | Label | Accessible name |
|---|---|---|---|
| All (default) | chrome fill, no edge | `Type: All` | `Type: All, reads every code` |
| Barcode | chrome fill, 2px inset `cam-accent` edge | `Type: Barcode` | `Type: Barcode, reads barcodes only, not QR codes` |
| QR | chrome fill, 2px inset `cam-accent` edge | `Type: QR` | `Type: QR, reads QR codes only` |
| Hover (pointer with hover) | rgba(0,0,0,0.70) | unchanged | unchanged |
| Active | rgba(0,0,0,0.80) | unchanged | unchanged |
| Focus (keyboard) | `camera-focus-ring` (3px white inside 2px black) | unchanged | unchanged |
| Loading (detector rebuilding) | unchanged; pill shows `Get ready` then `Loading scanner` if still building | unchanged | unchanged |
| Disabled | none; the control is always available in Barcode mode | | |

- The edge is a redundant cue; the label text carries the lock (rule:
  meaning never by color alone). The accessible name starts with the
  visible label (WCAG 2.5.3). No `aria-pressed`: it is a cycling button like
  Area, not a toggle.
- Under 560px height the mode row already lays its children side by side;
  Type and the mode switch share it the way Pattern does.

### 3.2 Status pill under a lock

| Type | Area 1/1 | Area reduced | After 8 s hint |
|---|---|---|---|
| All | `Point at a barcode` (unchanged) | `Line up one code in the frame` (unchanged) | unchanged (`PILL_HINT` / `PILL_HINT_LIGHT`) |
| Barcode | `Point at a barcode. QR is off.` | `Line up one barcode in the frame` | `QR codes are skipped. Tap Type to change.` |
| QR | `Point at a QR code` | `Line up one QR code in the frame` | `Only QR codes are read. Tap Type to change.` |

The locked hint replaces the generic hint, because under a lock the likelier
cause of "nothing happens" is the lock. `Get ready`, `Loading scanner`, and
`Light not available` are unchanged.

### 3.3 Chooser

Structure: one modal `<dialog id="chooser">` that covers the whole viewport.
Its backdrop and upper area are transparent (no `frozen-dim`, so codes and
numbers stay readable on the frozen frame). It holds two layers:

1. Marker layer (top area, `aria-hidden="true"`, pointer only): one
   outline and one number badge per entry, plus a tap target per entry.
2. Sheet (bottom): the existing `.sheet` look (`surface`, `radius-sheet`,
   `shadow-sheet`, 480px cap, 420px at `wide`, 85dvh cap, padding 16 plus
   safe areas).

Markers must live inside the dialog because `showModal()` makes everything
outside it inert, so the canvas cannot receive taps while the chooser is
open.

Sheet content, top to bottom:

- Heading `type-heading`: `2 codes found` (`id=chooser-title`, dialog
  `aria-labelledby`).
- Body `type-small` `text-muted`: `Choose the one to copy.`
  (`id=chooser-body`, dialog `aria-describedby`).
- List (`ul`, scrolls inside the sheet when it overflows): one row per
  entry, a full-width `<button class="row">` (existing History row: 64px
  min, padding 12/16, `divider` separator, hover and active `divider`
  fill, inset focus ring). Row layout: number badge at left (32px), then a
  column with the format tag (`.format-tag.row-tag`) above the value
  (`.row-value`, mono 17/24, two-line clamp).
- Action row: `Scan again`, secondary button, full width, 56px. It is the
  dismiss action. No primary button: the rows are the actions, and the sheet
  has no default to promote over them.

Number badge (sheet and frame use the same badge):

- 32px circle, `cam-lock` (#A5B4FC) fill, 2px #0B1020 edge, number in
  #0B1020 `type-body` 600, tabular. Number on fill about 9.5:1 (computed
  with the WCAG relative-luminance formula). The dark edge keeps the circle
  visible on white sheets and bright frames.
- Rows show the badge as decoration (`aria-hidden`); the row name carries
  the number.

Portrait phone, 390 x 844, two entries:

```text
+------------------------------------+
|                                    |  no pill (cleared on freeze)
|      +----------------------+      |
|      | (1)+--------+        |      |  frozen frame, not dimmed
|      |    |||||||||| <- EAN |      |  outline 1 around EAN-13
|      |    +--------+        |      |
|      |        (2)+----+     |      |  outline 2 around QR
|      |           | QR |     |      |
|      +-----------+----+-----+      |
|====================================|  sheet top, shadow-sheet
| 2 codes found                      |  type-heading
| Choose the one to copy.            |  type-small, muted
|------------------------------------|
| (1)  [EAN-13]                      |  row, 64px+
|      5012345678900                 |
|------------------------------------|
| (2)  [QR code]                     |
|      https://example.com/p/501...  |  2-line clamp
|------------------------------------|
| [            Scan again          ] |  secondary, 56px
|           (safe area)              |
+------------------------------------+
```

Landscape phone (height < 560px and width >= 600px): the sheet becomes an end
side sheet so the frozen frame stays visible beside it.

```text
844 x 390
+-------------------------------------+--------------------+
|        +---------------------+      | 2 codes found      |
|        | (1)+-----+  (2)+--+ |      | Choose the one ... |
|        |    |||||||    |QR| |      |--------------------|
|        |    +-----+    +--+ |      | (1) [EAN-13]       |
|        +---------------------+      |     5012345678900  |
|                                     | (2) [QR code]      |
|                                     |     https://exa... |
|                                     | [  Scan again   ]  |
+-------------------------------------+--------------------+
```

- Side sheet: width min(360px, 45vw) plus the end safe-area inset, full
  height, `radius-sheet` on the start corners, list scrolls, Scan again
  pinned at the bottom. Enter and exit: fade only (`dur-base`), so the
  bottom-sheet slide does not run sideways. Markers clamp into the visible
  area left of the sheet. Confidence MED: new placement for this app;
  the fallback is the standard bottom sheet at 85dvh, which works but
  hides most markers.

Tablet (width >= 600px, height >= 560px, for example iPad portrait): the
standard bottom sheet at the 420px cap, centered. The frame above it shows
all markers in the common case.

```text
820 x 1180
+------------------------------------------------+
|                                                |
|           +---------------------------+        |
|           |  (1)+-------+   (2)+---+  |        |
|           |     ||||||||       |QR |  |        |
|           |     +-------+      +---+  |        |
|           +---------------------------+        |
|                                                |
|          +------------------------+            |
|          | 2 codes found          |            |
|          | Choose the one to copy.|            |
|          | (1) [EAN-13] 50123...  |            |
|          | (2) [QR code] https... |            |
|          | [     Scan again     ] |            |
|          +------------------------+            |
+------------------------------------------------+
```

### 3.4 Outlines and markers on the frozen frame

- Draw outlines and badges in the marker layer (an SVG or positioned
  elements over the canvas), not into the frame canvas. On a pick, burn only
  the chosen outline into the canvas with the existing `strokeOutline`, so
  the result sheet shows the same single outline as today. Map video pixels
  to screen with the same object-fit: cover scale the canvas uses.
- Outline: existing detected-outline style (4px `cam-lock`, 2px #0B1020
  outer). Every entry uses the same style; the numbers tell them apart. No
  per-code colors.
- Entry with no corner points: no outline; place the badge at the
  bounding-box top-left.
- Badge position: centered on the outline corner nearest the screen's top
  left (smallest x + y). Clamp so the badge stays at least 8px inside the
  visible region: below the top safe area, above the sheet top (portrait,
  tablet) or before the sheet start edge (landscape side sheet).
- Tap targets, pointer only:
  - Badge: 48 x 48 centered on the badge.
  - Code: the code's screen bounding box, grown to at least 48 x 48 about
    its center.
  - Stacking: badges above boxes; a smaller box above a larger one, so
    overlapping codes stay reachable.
  - Badge collision: if two badge targets overlap, move the later badge to
    its code's bottom-right corner (same clamping). If they still overlap,
    leave them; the rows stay the full path.
- Pressed marker: badge inverts (#0B1020 fill, `cam-lock` number) for
  `dur-fast`, then the pick runs. Taps outside every target do nothing.
- The viewfinder corners stay in the locked state during the chooser.

### 3.5 Type, color, spacing, components

No new font, color role, radius, shadow, or icon. Reused tokens: `type-heading`,
`type-small`, `type-row-value`, `type-control-label`, `type-body`, `surface`,
`text`, `text-muted`, `divider`, `cam-lock`, `cam-accent`, `focus-ring`,
`camera-focus-ring`, spacing 4px scale, `radius-sheet`, `radius-pill`,
`radius-control`, `shadow-sheet`. New only: the number badge (built from
existing colors) and the landscape side-sheet placement.

## 4. Interaction and motion

- M1 | Freeze with 2+ codes: corners lock (`dur-fast`), one beep and one
  40ms vibration, pill clears; same signals as a single read, because the
  scanner did find codes. No second beep on pick. Communicates: the frame
  is held.
- M2 | Chooser enter: sheet slides up `dur-base` `ease-out`; markers and
  outlines fade in over `dur-fast` with it. Communicates: these are the
  candidates.
- M3 | Pick: the chooser closes without its exit animation; in the same
  frame the canvas gets the single outline and the result sheet opens with
  its normal enter and `frozen-dim` backdrop. Communicates continuity:
  the picked code becomes the result. Avoids a down-then-up double slide.
- M4 | Copy runs inside the pick's click handler (`copyText` before any
  await that ends the gesture). On iPhone Safari this pick is a user gesture,
  so the copy has a better chance than today's auto-copy. Never show
  "Copied" unless the write resolved (existing rule).
- M5 | Dismiss: sheet exits `dur-base` `ease-in`, markers fade, then
  `resumeScanning(true)`: `Get ready` for 1.5 s, live video, scanning.
- M6 | Type change: label swaps at once; pill shows `Get ready` 1.5 s
  (existing Area behaviour).
- M7 | Reduced motion: chooser sheet and markers fade over `dur-fast`, no
  translation; corners change color instantly (existing rule); the pressed
  badge inversion is a color change and stays.

## 5. Responsive behaviour and states

- Portrait phone: bottom sheet; markers clamp above the sheet top.
- Landscape phone (< 560px tall, >= 600px wide): end side sheet, fade
  only. Landscape narrower than 600px is not a real phone case; use the
  bottom sheet.
- Tablet and desktop: bottom sheet at 420px cap.
- Enlarged text (200%): rows grow; the list scrolls inside the 85dvh cap;
  Scan again stays pinned below the list. The Type label truncates with
  ellipsis like Pattern; the accessible name stays whole.

States:

| Surface | State | Design |
|---|---|---|
| Type | Storage blocked | choice works for this page, not saved; no message (matches Area) |
| Type | Stored value invalid or missing | All (C7) |
| Type | Detector for the set fails to build | developer falls back to filtering results from the all-formats detector; no user-facing change |
| Chooser | 2 entries | as wireframed |
| Chooser | Many entries | list scrolls; heading counts all (`5 codes found`) |
| Chooser | Long value (> 200 chars, `LONG_VALUE`) | row clamps to 2 lines; name uses the length form |
| Chooser | Page hidden while open | chooser stays open; nothing resumes until dismissed or picked |
| Chooser | Copy fails after pick | result sheet in its existing not-copied or failed state; History still gets the entry (as today) |
| Chooser | Empty, loading | not reachable: opens only with 2+ entries, after detection |

## 6. Accessibility

- Type control: native button, name per 3.1, starts with the visible
  label. On change, announce through `#live` (as Area does):
  `Reading all codes.`, `Reading barcodes only, not QR codes.`,
  `Reading QR codes only.`
- Chooser: `showModal()` gives the focus trap and Escape (`cancel`).
  Escape runs the same path as Scan again (preventDefault, then dismiss),
  like the result sheet.
- Initial focus: row 1. With the dialog's label and description, a screen
  reader reads "2 codes found, dialog, Choose the one to copy." then row
  1's name. No extra live announcement, to avoid double speech.
- Focus order: row 1, row 2, ... row n, Scan again. Markers are not in the
  focus order or the accessibility tree; rows are the keyboard and screen
  reader path to the same function (WCAG 2.1.1 met through rows).
- Row names: `1, EAN-13, 5012345678900`. Over `LONG_VALUE` characters:
  `2, QR code, 312 characters`. The visible format tag and value are inside
  the button, so the name matches the visible content order.
- Focus after pick: result sheet's existing rule (Scan again if copied,
  else Copy). Focus after dismiss: the Type control, because a user who
  dismissed a chooser is the one most likely to lock a type next. It is
  visible and in the bottom zone.
- Contrast: badge number about 9.5:1; badge edge #0B1020 against white
  surface and against `cam-lock` meets 3:1; Type edge `cam-accent` on
  black chrome 7.0:1 (`DESIGN.md`). Rows reuse checked tokens.
- Targets: rows 64px tall, Scan again 56px, Type 48px, markers at least
  48 x 48.
- Reduced motion: section 4, M7.
- Hand to the accessibility audit: VoiceOver on iPhone (dialog
  announcement, row names, Escape equivalent via two-finger scrub), TalkBack
  on Android, keyboard-only desktop, 200% text, axe scan of the open chooser
  (check that the `aria-hidden` marker layer holds nothing focusable).

## 7. Acceptance scenarios: design answers

| ID | Design answer |
|---|---|
| C1 | Type All detects both inside the guide: freeze, outlines 1 and 2, chooser lists `EAN-13 5012...` and `QR code https...`. Tap the EAN-13 row: copy in the tap, History adds only the EAN-13, result sheet as today. |
| C2 | Tap marker 2 or the QR box on the frame (pointer targets in the dialog's marker layer): same pick path for the QR. |
| C3 | Scan again button or Escape: no copy, no History, all listed values enter the 2 s ignore list, `Get ready` 1.5 s, scanning. Backdrop taps do nothing (existing sheets have no backdrop dismissal, and here the frame area holds the markers). |
| C4 | Type QR: detector reads `qr_code` only; one code, no chooser; pill `Point at a QR code`. |
| C5 | Type Barcode: detector reads the 9 linear formats; one code, no chooser; pill `Point at a barcode. QR is off.` |
| C6 | One distinct code: the chooser never opens; existing flow unchanged. |
| C7 | `code-type-v1` holds `all`, `linear`, or `qr`; anything else, or no storage, reads as All. Label and pill restore on load. |
| C8 | Area 1/4: only codes whose center is inside the guide count (current `pickClosestInArea` test); one inside, one outside means one entry, no chooser. Markers appear only for counted codes. |
| C9 | Type name `Type: QR, reads QR codes only` plus a change announcement; chooser opens with focus on row 1, each row named `n, format, value`, Escape and Scan again dismiss, focus returns to Type (dismiss) or the result rule (pick). Reduced motion per M7. |
| C10 | Type QR: Data Matrix is outside the QR set and is never returned; the QR alone is read, no chooser. |

## 8. Strings (draft, for `src/strings.ts`)

| Key (proposed) | Text |
|---|---|
| `TYPE_CTRL` | `(label) => \`Type: ${label}\`` |
| `TYPE_LABELS` | `{ all: "All", linear: "Barcode", qr: "QR" }` |
| `TYPE_ARIA` | `{ all: "Type: All, reads every code", linear: "Type: Barcode, reads barcodes only, not QR codes", qr: "Type: QR, reads QR codes only" }` |
| `LIVE_TYPE` | `{ all: "Reading all codes.", linear: "Reading barcodes only, not QR codes.", qr: "Reading QR codes only." }` |
| `PILL_SCANNING_LINEAR` | `Point at a barcode. QR is off.` |
| `PILL_SCANNING_QR` | `Point at a QR code` |
| `PILL_AREA_LINEAR` | `Line up one barcode in the frame` |
| `PILL_AREA_QR` | `Line up one QR code in the frame` |
| `PILL_HINT_LINEAR` | `QR codes are skipped. Tap Type to change.` |
| `PILL_HINT_QR` | `Only QR codes are read. Tap Type to change.` |
| `CHOOSER_TITLE` | `(count) => \`${count} codes found\`` |
| `CHOOSER_BODY` | `Choose the one to copy.` |
| `CHOOSER_ROW_ARIA` | `(n, format, value) => \`${n}, ${format}, ${value}\`` |
| `CHOOSER_ROW_ARIA_LONG` | `(n, format, length) => \`${n}, ${format}, ${length} characters\`` |
| Dismiss button | reuse `BTN_SCAN_AGAIN` (`Scan again`) |

Unchanged and reused: `PILL_SCANNING`, `PILL_AREA`, `PILL_HINT`,
`PILL_HINT_LIGHT`, `PILL_GET_READY`, `PILL_LOADING`, `formatName` values.

## 9. Open questions and what to validate with users

- Q1 | Partial frames: with two codes in view, a frame may decode only one
  and give an instant single result (C6 rule). Measure how often this
  happens on real labels; if often, consider one extra detect pass before a
  single-code commit. Not designed in, because C6 requires today's timing.
- Q2 | Does "Barcode" as a type name confuse users next to the "Barcode"
  mode? Test with 5 users: ask them to make the scanner ignore QR codes.
- Q3 | Order: nearest-to-center versus reading order. Watch whether users
  look for "1" at the top left.
- Q4 | Landscape side sheet versus bottom sheet: confirm on a real phone
  that markers stay usable.
- Q5 | Does the extra 56px in Barcode mode's mode row shrink the guide too
  much on a 375 x 667 phone at Area 1/1? Check the screenshot.

## 10. DESIGN.md additions (for the web developer to apply)

Components, add after **Pattern control**:

- **Type control** (Barcode mode only): the Pattern control component in
  the same slot above the mode switch. Label `Type: All`, `Type: Barcode`,
  or `Type: QR`; tap cycles All, Barcode, QR. Barcode and QR add a 2px
  inset `cam-accent` edge; the label carries the state. Name starts with
  the label and spells out the effect ("Type: QR, reads QR codes only").
  Each change saves (`code-type-v1`), announces, and pauses detection
  1.5 seconds. Barcode reads EAN-13, EAN-8, UPC-A, UPC-E, Code 128,
  Code 39, Code 93, ITF, Codabar; QR reads QR only; Data Matrix, PDF417,
  and Aztec only under All.
- **Number badge**: 32px circle, `cam-lock` fill, 2px #0B1020 edge,
  #0B1020 `type-body` 600 tabular number. Pressed (frame only): #0B1020
  fill, `cam-lock` number.
- **Code chooser**: full-viewport modal dialog, transparent backdrop, no
  `frozen-dim`. Top: an `aria-hidden` marker layer with every candidate's
  detected outline and number badge, pointer targets at least 48 x 48
  (badge above box, smaller box above larger). Bottom: result-sheet look
  with heading "{n} codes found", muted "Choose the one to copy.", History
  rows led by the number badge (format tag, value), and a full-width
  secondary Scan again. Focus starts on row 1. Escape equals Scan again.
  Backdrop taps do nothing. Landscape under 560px tall and at least 600px
  wide: end side sheet, min(360px, 45vw), fade only.

Status pill, append: under a Type lock the pill names it (`Point at a QR
code`, `Point at a barcode. QR is off.`) and the 8-second hint names the
lock instead of the generic hint.

Rules, add:

- The chooser opens only for 2 or more distinct values inside the guide
  region; one code always follows the single-read flow.
- Nothing is copied or saved until the user picks. Copy runs inside the
  pick gesture.
- After a chooser pick or dismissal, every listed value is ignored for the
  rescan cooldown.

Layout, append to the mode-row line: Barcode mode shows the Type control
where Text mode shows the Pattern control, so both modes give the guide the
same band.

Open items, replace "Choice when several codes are in frame: proposed
'closest to frame center'; TBD with engineering." with: "Several codes in
frame: chooser for 2+ distinct values (22-code-choice-design.md). Partial
frame reads (only one of two codes decoded) need measuring on real labels."

## Unverified

- Unverified: whether rebuilding a native `BarcodeDetector` or the
  zxing-wasm ponyfill per format set is cheap on iPhone Safari and Android
  Chrome; A2 is a preference, not a measurement.
- Unverified: iPhone Safari clipboard success when `copyText` runs inside
  the pick's click handler (M4); device-only.
- Unverified: how often a real frame with two codes decodes only one of
  them (Q1).
- Unverified: VoiceOver and TalkBack output for the chooser dialog name,
  description, and row names; axe result for the `aria-hidden` marker
  layer.
- Unverified: the landscape side sheet and marker clamping on a real phone;
  the 375px-wide guide height with the Type control added (Q5). No
  screenshots of the new screens exist yet.
- Unverified: the 9.5:1 badge contrast is my calculation from the WCAG
  relative-luminance formula, not a tool run.
- Unverified: camera bar width figures (352px for four controls) are
  computed from `styles.css` values, not measured in a browser.
- Not checked this session: current WCAG or platform guidance by web
  search; all accessibility references are to the existing `DESIGN.md`
  figures (WCAG 2.2 SC 2.5.8, 2.5.3, 2.1.1).
