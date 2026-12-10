# Read mode: full text and label reading: interface design

Inputs: `30-read-brief.md` (questions 1 to 5, scenarios R1 to R6),
`31-read-architecture.md` (components C1 to C9, decisions D1 to D9),
`20-session.md`, `22-code-choice-design.md` sections 3.1 and 10,
`DESIGN.md`, `PRODUCT.md`, `index.html`, `src/styles.css`,
`src/strings.ts`, `screens/10-text-scanning-dark.png`.

Design only. No code changed. The user approves this direction before
any build.

## Decisions for the user

Each has a recommended default; the design below uses it. Changing one
changes only the sections named.

| ID | Decision | Recommended | Alternative | Affects |
|---|---|---|---|---|
| U1 | Mode name | `Read` (switch reads `Barcode \| Text \| Read`) | `Read text` (clearer to a first-time user, but 9 characters crowd a 3-way switch at large text) | 3.1, strings |
| U2 | Where saved reads live | The existing History panel, one list, Read rows tagged `Read` and opening the reader | A separate "Saved reads" list reached from the reader | 3.6, strings |
| U3 | Is a read saved automatically | No. Save on demand (leaflet text can be personal); Done asks before discarding a read with 2 or more parts | Auto-save every read like codes, capped at 20 | 3.4, 3.6 |
| U4 | Is the photo kept | In memory only while the reader is open, for "Show photo" and "Check on photo"; never saved, never in History | Keep the photo with a saved read (more storage, more personal data, needs IndexedDB) | 3.4, 3.6 |
| U5 | Unclear table values | Show what the scanner read, marked `unclear`, never as a plain number | Hide the raw text and show only `unclear` (safer for a user who might miss the marker; less useful when the raw text was right) | 3.4.3 |
| U6 | Default reading size | Step 2 of 5 (24px body), larger than the rest of the app | Step 1 (20px) to match app body more closely | 3.4.4 |
| U7 | Clear all in History | Clears scans and saved reads together, and the question names both counts | Clear only scans; reads deleted one by one | 3.6 |

## 1. Design read

Designing: Read mode, a still-photo text reader with a large-text reader
view, for people who find small print hard to read (low vision, older
users, poor light) reading packaging, leaflets and instructions, vibe
calm and plain, on mobile web (iPhone Safari first, Android Chrome,
iPad, desktop webcam), design system locked `DESIGN.md` with proposed
additions in section 10.

- Mode: new capability inside an existing product. Camera screen is a
  targeted refinement (Operate); the reader view is a new surface in
  Read mode (the visitor understands text; wayfinding and a reading
  column first) built from the locked tokens.
- VARIANCE 2: same centered camera layout and components as Barcode and
  Text; the reader is a single column. Reason: locked system, and an
  audience that benefits from predictable placement. HIGH.
- DENSITY 2: one shutter on the camera; the reader shows one block of
  text at large size with a fixed action dock. Reason: low-vision users
  at 24px to 44px body text cannot take density. MED (not user-tested).
- MOTION 1: existing `dur-fast` and `dur-base` only; read-aloud
  highlight moves instantly; auto-scroll is the only new movement.
  Reason: motion adds nothing to reading and costs attention. HIGH.

Assumptions stated instead of questions:

- A1 | The architecture's recommendation stands: on-device tesseract.js,
  tap to capture a still, structure and nutrition parsing with
  confirmed / unclear / not read states, no cloud path in the first build.
- A2 | Read OCRs only what sits inside the Read guide, mapped to the still
  (what the user framed is what gets read). Because video uses
  `object-fit: cover`, text outside the visible area would otherwise be
  read without the user seeing it. MED: engineering confirms the mapping
  from preview to `takePhoto()` frame.
- A3 | Scan area does not apply in Read: the guide always fills the free
  band. The Area control is hidden in Read, which frees a camera-bar slot.
  Barcode and Text keep their own stored sizes (session rule unchanged).
- A4 | English only (architecture A2).

## 2. Material, idea, information architecture, flow

### 2.1 Material inventory

- Real: the live camera, the captured still, OCR word boxes with
  confidence, the structured document (headings, paragraphs, printed
  step numbers, nutrition grid with per-cell state), the existing
  `cam-lock` outline, value label, History rows, Light, pinch zoom, live
  region, `speechSynthesis`, `navigator.share`, `copyText`.
- Absent: real packaging photos, any measurement of iPhone OCR time,
  usability data from low-vision users, a speech-rate preference.
  The design does not depend on any of these; open questions list them.

### 2.2 Idea

Subject inventory: the pack in the user's hand; the photo they chose;
print too small to read; the nutrition panel grid; printed step numbers;
the user's own voice for reading (speech); glare and curves; a phone held
close; the "check the pack" habit; doses and allergens that must be right.

Idea sentence: on this screen, the photo the user took stays tied to
every word the app read from it: each unclear value points back to its
exact spot on the photo, outlined the way a scanned code is outlined
today.

Competitor test: a generic OCR app ("Copy text from image") shows text or
the image, not the link between an unsure value and where it was printed.
The sentence fails for it, so the device belongs here. It also extends
the locked System idea (outline on the frozen frame) instead of adding a
new one. MED.

### 2.3 Screens and the question each answers

- S1 Camera, Read mode: "Is the text framed well enough to capture?"
  Data: live frame, quality hint.
- S2 Reading (processing): "Is it working, and how long?" Data: stage
  and percent.
- S3 Reader: "What does the label say, and which parts should I check?"
  Data: structured document, unclear count.
- S4 Photo check: "Is this value what the pack says?" Data: still plus
  the word box.
- S5 Couldn't read this: "Why did it fail and what do I change?" Data:
  failure cause.
- S6 History with Read rows: "Where is the label I saved?"

### 2.4 Flow

```text
Camera, Read mode (S1)
  | live quality hint in pill every ~300 ms (never blocks the shutter)
  | tap Take photo (or Space/Enter on it)
  v
Reading (S2): frozen still, sheet with stage + progress, Cancel
  |-- Cancel ------------------------------------> S1, nothing kept
  |-- worker error ------------------------------> S5 (still kept, Try again re-reads it)
  |-- gate fails (no words, too small, mostly unclear) --> S5 (cause-specific advice)
  v
Reader (S3), focus on the h1
  |-- Read aloud / Pause / Stop      (stays in S3)
  |-- Smaller / Larger               (stays in S3, size remembered)
  |-- Photo  ------------------------> S4 pane or overlay, Hide photo returns
  |-- tap an unclear word or cell --> S4 zoomed to its box, outlined
  |-- Copy / Share / Save            (stays in S3, status in dock)
  |-- Add more ----------------------> S1 in "part n" state --> S2 --> S3 with Part n appended
  |-- Retake ------------------------> S1, last part discarded
  |-- Done --------------------------> S1 (if unsaved and 2+ parts: confirm bar first)
History (S6)
  |-- tap a Read row -----------------> S3 opened from History (no photo; Delete instead of Save)
```

## 3. Design spec

### 3.1 Mode switch and camera screen (S1)

Mode switch becomes three native buttons in the same 320px-capped
segmented control: `Barcode | Text | Read`, each about 101px wide inside
the cap, 48px min height, `aria-pressed` on the selected one. Under 200%
text the labels fit; above it the segment labels wrap to two lines and
the control grows (no truncation).

Mode row slot (shared with 22-code-choice-design.md 3.1): the full-width
control above the switch is per mode, never two at once:

| Mode | Slot above the switch |
|---|---|
| Barcode | Type control (`Type: All`), owned by 22 |
| Text | Pattern control, or `Try again` when OCR failed to load |
| Read | Shutter `Take photo`, or `Try again` when OCR failed to load |

The shutter is a different component from Type and Pattern because it is
the screen's primary action:

- 64px tall (Type and Pattern are 48px), full width in the 320px cap,
  `radius-control`, `label-paper` (#FFFFFF) fill, 2px #0B1020 edge, camera
  icon (new 24px line icon) plus label `Take photo` in #0B1020
  `type-body` 600 (18.9:1). White reads as a shutter on dark chrome and
  stays distinct from the `cam-accent` selected segment just below it.
  The #0B1020 edge keeps the edge visible over white paper.
- States: hover rgba(255,255,255,0.90) fill; active #E2E8F0 fill and scale
  0.98 (no scale under reduced motion); focus `camera-focus-ring`; busy
  (capture in flight, under 3 s) label `Taking photo`, not focusable twice
  (ignores repeat taps, stays visible); disabled only while OCR assets
  have failed (replaced by `Try again`).
- Accessible name `Take photo and read the text`; starts with the visible
  label (WCAG 2.5.3).
- Never disabled by a quality hint (architecture Q2).

Camera bar in Read: Light, History, Zoom reset (when zoomed). Area is
hidden (A3). Three controls fit the bar on a 375px phone.

```text
Read mode, portrait 390 x 844
+------------------------------------+
|     ( Hold steady )                |  status pill (hint)
|                                    |
|  +------------------------------+  |
|  |                              |  |  Read guide: fills the free band,
|  |   (live video of the label)  |  |  width min(92vw, 560px), same
|  |                              |  |  28px white corners
|  |                              |  |
|  +------------------------------+  |
|                                    |
|  [  (cam)   Take photo         ]   |  shutter 64px, white
|  [ Barcode |  Text  | ##Read## ]   |  mode switch
|       Light     History            |  camera bar
+------------------------------------+
```

Pill text in Read, one at a time, highest first:

| Condition (C2, 320px frame) | Pill |
|---|---|
| OCR assets loading (first use) | `Loading text scanner 40%` with the 6px progress bar |
| Blur | `Hold steady` |
| Clipped highlights over threshold | `Glare: tilt the pack` (Light on: `Glare: tilt the pack or turn off Light`) |
| Low mean brightness | `Too dark: try Light` (no Light: `Too dark: find more light`) |
| None of the above | `Fill the frame with the text, then tap Take photo` |
| Add more, part n | `Part {n}: point at the next part` |

Hint changes are announced at most once every 4 s and only when the text
changes, so VoiceOver users are not flooded.

Add more state (S1 entered from the reader): the mode switch is replaced
in place by a secondary camera-chrome button `Back to text` (48px, same
width), because switching mode mid-document would orphan the read. The
shutter label becomes `Take photo of part {n}`.

### 3.2 Reading (S2)

```text
+------------------------------------+
|  (frozen still, frozen-dim)        |
|                                    |
|  +------------------------------+  |
|  |  outline of the read area    |  |  cam-lock, 4px, static
|  +------------------------------+  |
| .--------------------------------. |
| | Reading text                   | |  type-heading, h2
| | [==========-------]  62%       | |  6px bar, accent, named by the heading
| | Large labels take a few        | |  type-small text-muted
| | seconds.                       | |
| | [          Cancel            ] | |  secondary, 56px
| '--------------------------------' |
+------------------------------------+
```

- Result-sheet component (`surface`, `radius-sheet`, `shadow-sheet`).
- Stages and labels: `Preparing photo`, `Loading text scanner {p}%`
  (first use only), `Reading text {p}%`, `Reading the table` (second pass,
  when a nutrition panel is detected). Percent shows only when the engine
  reports one (existing rule).
- Announcements: each stage change once; percent at 25, 50, 75 only.
- Cancel stops the job (token, like `loopToken`), discards the still,
  returns to S1 with `Get ready` for 1.5 s.
- Focus moves to the sheet heading; Escape equals Cancel.

### 3.3 Couldn't read this (S5)

Same sheet over the frozen still (the user sees what was captured, which
often explains the failure). Heading `Couldn't read this`, then one
cause-specific line, then actions.

| Cause (from the gate) | Body |
|---|---|
| No words found | `No text found. Point at the printed text and fill the frame.` |
| Median word height too small | `The text is too small in the photo. Move closer or pinch to zoom, then try again.` |
| Most words unclear | `The photo isn't clear enough. Hold steady, avoid glare, and try the light.` |
| Curved surface likely (most words unclear at one side; engineering decides if detectable) | `Text on a curve is hard to read. Turn the pack so one part faces you, then use Add more for the rest.` |
| Worker crash or timeout | `Something went wrong while reading. Try again.` |

Actions: primary `Take another photo` (back to S1, Read). For worker
crash only, primary is `Try again` (re-reads the same still) and
`Take another photo` becomes secondary. Tertiary `Tips for small print`
expands, in place, four lines: hold the phone a hand's width away and
pinch to zoom; tilt to move glare off the text; turn on Light in dim
rooms; for a round bottle, photograph each side with Add more.

### 3.4 Reader (S3)

Full-screen page on `bg`, not a sheet over video: results are long and
the user will scroll. The camera stops while the reader is open and
restarts on Done, Add more, or Retake.

```text
Reader, portrait 390 x 844, size step 2 (24px)
+------------------------------------+
| Text from photo          (h1, 20px)|  non-interactive top bar, 56px
|------------------------------------|
| ! 3 values in the table are        |  summary banner, caution-tint
|   unclear. They're marked          |
|   "unclear". [Check on photo]      |
|                                    |
| COOKING DIRECTIONS          (h2)   |
|                                    |
| 1. Preheat oven to 200 C.          |  ol, printed numbers
| 2. Remove film and place on        |
|    a tray.                         |
| 3. Cook for 25 minutes.            |
|                                    |
| Nutrition information   (caption)  |
| Servings per package: 8            |
| Serving size: 30 g                 |
|          Per serve   Per 100 g     |
| Energy    480 kJ     1600 kJ       |
| Protein  [32g    ]   10.7 g        |  unclear cell: dashed box +
|          unclear                   |  "unclear" word
| Sodium    not read   320 mg        |
|                                    |
| Read on this phone. Check doses    |  closing note, type-small
| and allergens against the pack.    |
| [ Add more ]   [ Retake ]          |  end-of-text actions
|------------------------------------|
| [ A- ] [  > Read aloud  ] [ A+ ]   |  dock row 1, 56px
| Photo  Copy  Share  Save   Done    |  dock row 2, 64px icon controls
+------------------------------------+
```

#### 3.4.1 Structure and hierarchy

- Top bar: h1 `Text from photo` (`type-heading`), sticky, non-interactive
  (thumb-zone rule: controls sit at the bottom). When opened from History
  the h1 is the saved title.
- Reading column: side padding `space-4`, max width 40em at the current
  size (about 65 characters at step 1; fewer at larger steps, which is
  expected), centered on wide screens.
- Blocks, all real DOM text rendered with `textContent`:
  - Heading: `h2` (part dividers are also `h2`, so detected headings are
    `h3` when a document has parts). Weight 650, 1.2x body size.
  - Paragraph: `p`, line height 1.5, `space-4` after.
  - Steps: `ol` with each `li value` set from the printed number; number
    in weight 700, hanging indent. A gap or repeat in printed numbers shows
    a note line under the list: info icon + `Step numbers on the pack: 1,
    2, 2, 4. Check the order.`
  - Nutrition panel: see 3.4.3.
  - Unreadable block: a dashed 2px `border-control` box with the alert
    icon and `This part was too small to read. Move closer and use Add
    more.` No OCR noise is shown.
  - Part divider (Add more): `h2` `Part 2`, preceded by a 1px `divider`
    rule.
- Summary banner (top of the column, only when needed), `caution-tint`
  fill, alert icon, `text` color:
  - Unclear words or cells: `{n} words are unclear.` and/or `{n} values in
    the table are unclear.` then `They're marked "unclear".` and a
    tertiary `Check on photo` that opens S4 at the first unclear item.
  - Table layout failed: `Couldn't read the table layout. Showing the
    panel as plain text.` (architecture fallback, never a guessed table).
  - The banner is a `role="note"` region, first in reading order after
    the h1.
- Closing note (always, `type-small text-muted`): `Read on this phone.
  Check doses, allergens and other important details against the pack.`
  Placed at the end so it does not push the text down; the summary banner
  covers the cases where checking matters most (architecture F5). LOW
  confidence that users read it.
- End-of-text actions: secondary `Add more` and secondary `Retake` side
  by side (stack under large text). `Retake` reads `Retake part {n}` when
  parts > 1 and discards only the last part.

#### 3.4.2 Unclear words in running text

- The word keeps the text the scanner read, inside a `caution-tint` box
  with a 2px dashed `caution` underline (shape cue, not color alone),
  followed by visually hidden ` (unclear)`.
- The box is a button only when a photo exists (`Check on photo`, name
  `{word}, unclear. Check on photo`); otherwise a plain span.
- A line where most words are unclear becomes an unreadable block
  (architecture Q3), so the dashed marker stays rare enough to mean
  something.

#### 3.4.3 Nutrition table (R2)

Semantic `table` with `caption` `Nutrition information`, `th scope="col"`
for `Per serve` and `Per 100 g` (or `Per 100 mL`, as printed),
`th scope="row"` for nutrient names. Servings per package and Serving
size are a `dl` above the table with the same cell states. Indented
sub-rows (Saturated under Fat, Sugars under Carbohydrate) are row headers
prefixed with an indent of `space-4` and spoken as printed (`Saturated`);
the hierarchy is visual only.

| State | Visible | Accessible text and speech | Never |
|---|---|---|---|
| Confirmed | Value as printed, `text`, tabular nums | `480 kJ` (speech expands units: `480 kilojoules`) | |
| Unclear (U5 default) | Raw OCR text in a `caution-tint` box with 2px dashed `caution` border, then the word `unclear` on its own line, `type-small` 600 `caution` | `32g, unclear, check the pack` | shown as a plain number; repaired; computed from the other column |
| Not read | `not read` in `text-muted` italic, with a 16px dash-in-circle icon | `not read` | blank cell; a guessed value |

- Each unclear and not-read cell is a button when a photo exists: name
  `Protein per serve, unclear. Check on photo`. Tap opens S4 at that cell.
- Three cues per state (box shape, visible word, accessible text); color
  is the fourth. Passes "never by color alone" in grayscale. HIGH.
- Reflow: when the table's min content width exceeds the column (size
  step 3 and up on phones, or any step at 320px wide), each row renders as
  a stacked group: nutrient name as a bold line, then `Per serve: 480 kJ`
  and `Per 100 g: 1600 kJ` lines, rows separated by `divider`. No
  horizontal scroll. Developer note: if CSS changes `display` on table
  elements, add explicit `role="table"`, `row`, `rowheader`,
  `columnheader`, `cell` so WebKit keeps table semantics (SUSPECTED
  WebKit behaviour; verify with VoiceOver).

#### 3.4.4 Text size

- Five steps on the reader root (`data-size="1"` to `"5"`) mapping body to
  1.25rem (20px), 1.5rem (24px, default per U6), 1.875rem (30px),
  2.25rem (36px), 2.75rem (44px); line height 1.5, headings 1.2x. Built in
  rem so browser zoom and Dynamic Type multiply on top. Stored under
  `read-size-v1`.
- Controls: dock row 1 `Smaller` and `Larger`, 56 x 56 secondary buttons
  with a drawn small-A and large-A SVG icon and visible labels below in
  `type-control-label`. Names `Smaller text, size 2 of 5` / `Larger text,
  size 2 of 5`; at the end of the range the button is disabled with
  visible label unchanged and the name `Smallest size` / `Largest size`.
- On change, the reading position is kept: the first fully visible block
  before the change stays at the top after it.
- Dock and top bar do not scale with the reading size (they follow
  browser zoom only), so controls never crowd out the text.

#### 3.4.5 Read aloud

- Primary button in dock row 1, flex width: `Read aloud` (play icon).
  While speaking it becomes `Pause` (pause icon); paused: `Resume`.
  A `Stop` secondary appears in place of `Larger` while speaking or paused
  (Smaller stays). Stop returns to `Read aloud` from the start.
- Speech unit: one utterance per sentence (C7 splits blocks into
  sentences; table rows are one utterance each). This gives a current-
  sentence highlight from utterance `start` events without depending on
  `boundary` events. Pause is `speechSynthesis.pause()`; if a platform
  ignores it, the developer cancels and resumes from the current sentence
  (SUSPECTED need on iOS).
- Highlight: current sentence gets `accent-tint` fill plus a 2px `accent`
  underline (two cues). The reader keeps it in the middle third of the
  viewport with a scroll; reduced motion jumps instead of smooth scroll.
  If the user scrolls by hand while speaking, auto-scroll pauses until
  they tap `Show current sentence` (tertiary chip at the top of the dock)
  or the next block starts off-screen.
- Start point: from the top, or from the sentence the user last tapped
  while paused (tap a sentence to move the reading position; the
  sentence highlights). Open question: discoverability.
- Speech content: headings, then text; steps `Step 1. Preheat ...`;
  tables `Energy. Per serve, 480 kilojoules. Per 100 grams, 1600
  kilojoules.`; unclear `unclear, check the pack`; not read `not read`.
- Stops on Done, Add more, Retake, page hidden, or Photo overlay on phones.
  Announces `Reading stopped` (F7).
- Hidden only when `speechSynthesis` is missing. No voices: tap shows the
  dock status `Read aloud isn't available on this device`.

#### 3.4.6 Copy, Share, Save, Done (dock row 2)

Five 64px camera-control style buttons, but on `surface` with `text`
icons and labels (24px icon, `type-control-label` label). Centered group,
gaps fill the width.

| Control | Behaviour | Status (dock status line, `type-small`, live) |
|---|---|---|
| Photo | Toggles S4; `aria-expanded`. Hidden when no photo (History) | none |
| Copy | Plain text per architecture Q4 | `Copied` (`success` check) only after the write resolves; failure `Couldn't copy. Select the text and copy it.` |
| Share | `navigator.share({ text })`; hidden when unsupported | none on success (the share sheet is the feedback); `Couldn't share` on a non-abort error |
| Save | Saves to `read-history-v1`. Then label `Saved`, check icon, disabled | `Saved to History`; storage full or off: existing storage message, reader stays open |
| Done | Back to S1. Unsaved with 2+ parts: confirm bar replaces row 2: `Close without saving? This read will be lost.` [Save and close] secondary, [Close] `error-fill` | |

Opened from History: Save is replaced by `Delete` (destructive tertiary
look: `error` icon and label). Delete shows the confirm bar
`Delete this read? This can't be undone.` [Cancel] [Delete].

Dock: `surface`, top 1px `divider`, `shadow-sheet` not used (no video
behind), bottom padding `env(safe-area-inset-bottom)`. The reading
column gets bottom padding equal to the dock height so the last line is
never covered. Status line sits above row 1, 20px tall, reserved space
so the dock does not jump.

#### 3.4.7 Photo check (S4)

- Phone portrait: `Photo` opens a pinned pane over the top 45% of the
  reader, below the top bar; the text column scrolls beneath it. The
  still is pinch-zoomable and pannable, `object-fit: contain` on
  `#0B1020`. A `Hide photo` 48px button sits at the pane's bottom end
  corner (exception to the bottom-40% rule; it is also reachable via the
  dock `Photo` toggle, which is in the thumb zone).
- From an unclear item: the pane opens zoomed so the item's word box
  fills about half the pane width, with the `cam-lock` 4px outline and
  #0B1020 edge (the System idea). The tapped item in the text gets the
  `accent` 2px ring so both ends of the link are marked.
- Next/previous unclear: two 48px buttons in the pane, `Previous unclear`
  and `Next unclear`, with a count `2 of 3`, step through unclear items
  in reading order.
- The image is `alt=""` with the pane labelled `Photo you took` and a
  visible caption `Photo you took. Compare with the text below.`;
  screen-reader users get the text, not the image (R6).
- Wide layouts: see section 5.

### 3.5 Copy format (plain text)

```text
COOKING DIRECTIONS
1. Preheat oven to 200 C.
2. Remove film and place on a tray.

Nutrition information
Servings per package: 8
Serving size: 30 g
Energy: 480 kJ per serve, 1600 kJ per 100 g
Protein: 32g (unclear) per serve, 10.7 g per 100 g
Sodium: not read per serve, 320 mg per 100 g
```

### 3.6 History with Read rows (S6)

- One panel, one list, newest first (U2). Scans from `scan-history-v1` and
  saved reads from `read-history-v1` merge by time in the view only;
  storage stays separate (architecture D7).
- Read row: same History row component. Tag `Read` (pill, `accent-tint`
  like Text). Title (first heading or first 40 characters)
  in `type-body` (sans, not mono: it is prose), clamped to 2 lines. Meta
  `Today 14:02 · 2 parts · 3 unclear` (omit zero counts; `truncated` when
  flagged).
- Tap opens the reader (S3, from History). Row hint (accessible
  description) `Opens the text`, unlike scan rows (`Copies the value`).
- Count line: `12 scans, 3 saved reads on this device`.
- Clear all (U7): `Clear all 12 scans and 3 saved reads? This can't be
  undone.`
- Empty state unchanged; body gains `Saved reads show up here too.`

### 3.7 Type, color, spacing, components

- Type: existing families. New reader scale (section 3.4.4). Table values
  use `font-variant-numeric: tabular-nums` in the sans face (values are
  prose here, not codes).
- Color: existing roles plus a proposed `caution` pair for "unclear"
  (unclear is a semantic state, so it gets its own reserved role rather
  than borrowing `error` or `accent`):

| Role | Light | Dark | Checked (WCAG 2.x formula) |
|---|---|---|---|
| `caution` | #8A4B00 | #FCD34D | light 6.8:1 on #FFFFFF, 6.5:1 on bg, 6.2:1 on caution-tint; dark 12.4:1 on bg, 10.1:1 on surface, 9.2:1 on caution-tint |
| `caution-tint` | #FFF4D6 | #3A2E0A | `text` 16.3:1 light, 12.2:1 dark |

- Sentence highlight: `accent-tint` fill with `text` (16.0:1 / 11.9:1),
  plus 2px `accent` underline (light 5.6:1 on accent-tint; dark #818CF8 on
  #2A2B5E 4.4:1, above the 3:1 non-text minimum).
- Spacing: existing 4px scale. Reader block gap `space-4` at step 1, and
  scales as 0.75em so it grows with the text.
- New icons (24px grid, 2px stroke, drawn for the project): camera,
  play, pause, stop, text-smaller, text-larger, photo, copy, share, save,
  done (check), dash-in-circle. Existing alert, info, check reused.

## 4. Interaction and motion

- I1 | Mode change to Read: restarts the stream at higher resolution
  (C1); pill shows `Get ready` 1.5 s like other mode changes. Tells the
  user the camera is switching. HIGH.
- I2 | Shutter press: `dur-fast` scale 0.98 and a single 50ms vibration
  where supported; the still freezes. Confirms the capture happened,
  which matters for users who cannot see the preview well. MED.
- I3 | Sheet enter/exit (S2, S5): existing `dur-base` slide; reduced
  motion fades over `dur-fast`.
- I4 | Reader enter: fade `dur-base` (no slide; it is a page, not a
  sheet). Focus to h1; announce `Read {n} lines. {summary}` e.g.
  `Read 14 lines. 3 values in the table are unclear.`
- I5 | Part appended: scroll to and focus the new `Part n` heading;
  announce `Part {n} added`.
- I6 | Read-aloud highlight: instant fill change; auto-scroll smooth over
  `dur-base` (reduced motion: instant jump). Shows where speech is.
- I7 | Photo pane open: height expands over `dur-base` (reduced motion:
  instant). The zoom-to-box is instant in all cases, so the outlined box
  is never in motion while the user looks for it.
- I8 | Size change: no animation; the anchored block stays put.
- I9 | Dock status: text swap `dur-fast`, holds `status-hold` (2 s) for
  Copied and Saved, then clears.

## 5. Responsive behaviour and states

| Context | Camera (S1) | Reader (S3) | Photo (S4) |
|---|---|---|---|
| Phone portrait (< 600 wide) | As 3.1 | Single column, two-row dock | Pinned top pane, 45% |
| Phone landscape (< 560 tall) | Mode row side by side as today: shutter and switch share the row; shutter height 56px | Dock is one row: Smaller, Read aloud, Larger, Photo, Copy, Share, Save, Done (8 x 64px fits 667px+); top bar 44px | Pane becomes start-side split, 45% width |
| Tablet / wide (>= 600 wide, >= 560 tall) | Camera controls 320px cap as today; guide cap 560px | Text column max 40em; dock one row, 720px cap, centered | Photo pane is a persistent start-side split (45%) whenever a photo exists and the window is at least 900px wide; `Photo` toggles it |
| Desktop webcam | Space/Enter on the focused shutter; no global shortcut | Same as tablet | Mouse wheel zoom on the pane |

Large text (browser zoom or Dynamic Type 200%+): dock row 2 labels wrap
to 2 lines; if the dock would exceed 35% of the viewport height, row 2
collapses to `Photo`, `Copy`, `Done` and a `More` button that opens a
menu sheet with Share and Save. Row 1 never collapses.

States per screen:

- S1 empty/first use: OCR assets not cached yet: pill `Loading text
  scanner {p}%`, shutter shows `Take photo` but tapping it queues the
  capture and goes to S2 with the loading stage (no dead button). OCR
  load failure: slot shows `Try again`, pill `Text scanner didn't load`;
  Barcode keeps working.
- S1 offline with assets cached (R5): identical to online. Offline and
  not cached: pill `Text reading needs one online visit first`, slot
  `Try again`.
- S2 loading: as 3.2. Error: S5.
- S3 success: as 3.4. Partial: summary banner. Nothing confirmed in the
  table but text present: banner plus table with every cell unclear or
  not read; never hidden.
- S3 opened from History with `truncated` flag: banner `This read was
  too long to save in full. The end is missing.`
- S6 storage off: existing `History is off.`; Save shows the storage
  message.

Light and dark: reader, sheets and History follow the OS scheme with the
existing `bg`, `surface`, `text` roles and the new `caution` pair. The
photo pane is always on #0B1020 in both schemes so the still's edges are
visible. No separate high-contrast reading theme in this build (open
question).

## 6. Accessibility

- Every control is a native `button` with a visible label; names start
  with the label (2.5.3). Targets 48 x 48 minimum (shutter 64px tall).
- Reader is one `main` with one `h1`; headings, lists, and tables are
  semantic. Results are real text (R6). OCR text inserted via
  `textContent`.
- Focus order: h1, banner, document, end actions, dock status, dock row
  1, dock row 2. Focus moves to h1 on open, to new part heading on Add
  more, back to `Take photo` on returning to S1.
- Live region (existing `#live`): stage changes, reader summary, Copied,
  Saved, Reading stopped, part added. Not every hint or percent.
- Speech and VoiceOver: Read aloud is optional; the text itself is the
  accessible output. While VoiceOver speaks, app speech would overlap;
  the Read aloud button carries the description `Reads the text with the
  phone's voice. Screen reader users can read the text directly.`
- Unclear and not-read marking: visible word, shape cue, accessible text,
  color last. Passes grayscale.
- Size: reader steps plus browser zoom; reflow at 320 CSS px without
  horizontal scroll (1.4.10), table stacks.
- Reduced motion: no slide, scale, or smooth scroll; fades `dur-fast`;
  highlight instant. Vibration still fires.
- Hand to the accessibility auditor: VoiceOver and TalkBack pass through
  S1 to S6 on device; table semantics after reflow; live region volume
  during reading; speech overlap; 200% and 400% zoom; Switch Control and
  keyboard reachability of the photo pane and unclear buttons.

## 7. Acceptance scenarios: design answers

| ID | Design answer | Confidence |
|---|---|---|
| R1 instructions paragraph | Read mode, `Take photo`, S2 progress, reader with large paragraphs at 24px default, Smaller/Larger to 44px, Copy, Read aloud with sentence highlight. | MED: OCR on real photos unmeasured |
| R2 Australian NIP | Semantic table with Per serve / Per 100 g, Servings and Serving size above; every cell confirmed, unclear (raw text, dashed box, the word `unclear`) or `not read`; never a repaired or computed number; banner counts unclear values; Check on photo zooms to the cell; plain-text fallback banner when the grid fails. | HIGH for "never invents"; MED-LOW for usefulness (many cells may be unclear) |
| R3 numbered steps | `ol` with printed numbers as `value`; order note when numbers skip or repeat; speech says `Step n`. | MED |
| R4 curved or glossy small print | Live pill hints (steady, glare, dark), Light, pinch zoom, S5 with cause-specific advice and tips, Add more for each side of a bottle, unreadable blocks instead of noise. | MED: thresholds unmeasured |
| R5 offline after first load | Same UI offline; only the not-yet-cached case has its own pill and `Try again`. Depends on the C9 service worker. | HIGH for UI; delivery depends on C9 |
| R6 screen reader and large text | Native named controls, live announcements at stage level, semantic reader, table headers, accessible state text, reflow, size steps, reduced motion. | MED: no device screen-reader test yet |

## 8. Strings (draft, for `src/strings.ts`)

Draft copy in the product voice. Keys are suggestions.

| Key | Text |
|---|---|
| `MODE_READ` | `Read` |
| `MODE_READ_ARIA` | `Read mode` |
| `READ_SHUTTER` | `Take photo` |
| `READ_SHUTTER_ARIA` | `Take photo and read the text` |
| `READ_SHUTTER_PART` | `Take photo of part {n}` |
| `READ_SHUTTER_BUSY` | `Taking photo` |
| `READ_PILL_READY` | `Fill the frame with the text, then tap Take photo` |
| `READ_PILL_STEADY` | `Hold steady` |
| `READ_PILL_GLARE` | `Glare: tilt the pack` |
| `READ_PILL_GLARE_LIGHT` | `Glare: tilt the pack or turn off Light` |
| `READ_PILL_DARK` | `Too dark: try Light` |
| `READ_PILL_DARK_NO_LIGHT` | `Too dark: find more light` |
| `READ_PILL_PART` | `Part {n}: point at the next part` |
| `READ_PILL_OFFLINE` | `Text reading needs one online visit first` |
| `READ_BACK_TO_TEXT` | `Back to text` |
| `READ_STAGE_PREPARING` | `Preparing photo` |
| `READ_STAGE_READING` | `Reading text` / `Reading text {p}%` |
| `READ_STAGE_TABLE` | `Reading the table` |
| `READ_STAGE_NOTE` | `Large labels take a few seconds.` |
| `READ_CANCEL` | `Cancel` |
| `READ_FAIL_TITLE` | `Couldn't read this` |
| `READ_FAIL_NONE` | `No text found. Point at the printed text and fill the frame.` |
| `READ_FAIL_SMALL` | `The text is too small in the photo. Move closer or pinch to zoom, then try again.` |
| `READ_FAIL_UNCLEAR` | `The photo isn't clear enough. Hold steady, avoid glare, and try the light.` |
| `READ_FAIL_CURVE` | `Text on a curve is hard to read. Turn the pack so one part faces you, then use Add more for the rest.` |
| `READ_FAIL_ERROR` | `Something went wrong while reading. Try again.` |
| `READ_FAIL_RETAKE` | `Take another photo` |
| `READ_TIPS` | `Tips for small print` |
| `READ_TIPS_LINES` | `Hold the phone a hand's width away and pinch to zoom.` / `Tilt the pack to move glare off the text.` / `Turn on Light in dim rooms.` / `For a round bottle, photograph each side with Add more.` |
| `READER_TITLE` | `Text from photo` |
| `READER_UNCLEAR_WORDS` | `{n} words are unclear.` (1: `1 word is unclear.`) |
| `READER_UNCLEAR_CELLS` | `{n} values in the table are unclear.` (1: `1 value in the table is unclear.`) |
| `READER_UNCLEAR_MARKED` | `They're marked "unclear".` |
| `READER_CHECK_PHOTO` | `Check on photo` |
| `READER_TABLE_FALLBACK` | `Couldn't read the table layout. Showing the panel as plain text.` |
| `READER_UNREADABLE` | `This part was too small to read. Move closer and use Add more.` |
| `READER_STEP_ORDER` | `Step numbers on the pack: {list}. Check the order.` |
| `READER_PART` | `Part {n}` |
| `READER_NOTE` | `Read on this phone. Check doses, allergens and other important details against the pack.` |
| `READER_TRUNCATED` | `This read was too long to save in full. The end is missing.` |
| `CELL_UNCLEAR` | `unclear` |
| `CELL_UNCLEAR_ARIA` | `{raw}, unclear, check the pack` |
| `CELL_NOT_READ` | `not read` |
| `CELL_CHECK_ARIA` | `{row} {column}, {state}. Check on photo` |
| `NIP_CAPTION` | `Nutrition information` |
| `BTN_READ_ALOUD` | `Read aloud` |
| `BTN_PAUSE` / `BTN_RESUME_SPEECH` / `BTN_STOP` | `Pause` / `Resume` / `Stop` |
| `READ_ALOUD_DESC` | `Reads the text with the phone's voice. Screen reader users can read the text directly.` |
| `READ_ALOUD_NONE` | `Read aloud isn't available on this device` |
| `BTN_SHOW_CURRENT` | `Show current sentence` |
| `BTN_SMALLER` / `BTN_LARGER` | `Smaller` / `Larger` |
| `BTN_SMALLER_ARIA` / `BTN_LARGER_ARIA` | `Smaller text, size {s} of 5` / `Larger text, size {s} of 5` |
| `BTN_SMALLEST` / `BTN_LARGEST` | `Smallest size` / `Largest size` |
| `BTN_PHOTO` / `BTN_HIDE_PHOTO` | `Photo` / `Hide photo` |
| `PHOTO_CAPTION` | `Photo you took. Compare with the text below.` |
| `PHOTO_PREV` / `PHOTO_NEXT` / `PHOTO_COUNT` | `Previous unclear` / `Next unclear` / `{i} of {n}` |
| `BTN_SHARE` | `Share` |
| `SHARE_FAILED` | `Couldn't share` |
| `BTN_SAVE` / `BTN_SAVED` | `Save` / `Saved` |
| `LIVE_SAVED` | `Saved to History` |
| `BTN_DONE` | `Done` |
| `BTN_ADD_MORE` | `Add more` |
| `BTN_RETAKE` / `BTN_RETAKE_PART` | `Retake` / `Retake part {n}` |
| `CONFIRM_CLOSE_READ` | `Close without saving? This read will be lost.` |
| `BTN_SAVE_CLOSE` / `BTN_CLOSE` | `Save and close` / `Close` |
| `BTN_DELETE` | `Delete` |
| `CONFIRM_DELETE_READ` | `Delete this read? This can't be undone.` |
| `LIVE_READER_OPEN` | `Read {n} lines. {summary}` |
| `LIVE_PART_ADDED` | `Part {n} added.` |
| `LIVE_SPEECH_STOPPED` | `Reading stopped.` |
| `HISTORY_READ_TAG` | `Read` |
| `HISTORY_READ_HINT` | `Opens the text` |
| `HISTORY_READ_META` | `{time} · {parts} parts · {n} unclear` |
| `HISTORY_COUNT_MIXED` | `{scans} scans, {reads} saved reads on this device` |
| `CONFIRM_CLEAR_MIXED` | `Clear all {scans} scans and {reads} saved reads? This can't be undone.` |
| `HISTORY_EMPTY_BODY` (append) | `Saved reads show up here too.` |
| `START_BODY` (proposed change) | `Barcodes, QR codes, a code in printed text, or a whole label to read.` |
| `META_DESC` (proposed change) | `Scan barcodes, QR codes, or printed text with your camera. Copy it, or read a label in large text. Runs on your device.` |

`START_BODY`, `META_DESC` and `DOC_TITLE` changes are proposals; the
existing copy stays until the user approves.

## 9. Open questions and what to validate with real users

- Q1 | Shutter label: `Take photo` versus `Read this`. Test with older
  users which one they expect to produce text.
- Q2 | Do low-vision users notice the dashed `unclear` marker and the raw
  value next to it, or do they read the raw number as fact (U5)?
- Q3 | Speech rate: iOS default may be too fast for this audience. A
  `Speed` control is out of this build; validate need.
- Q4 | Tap-a-sentence to move the read-aloud position: discoverable?
- Q5 | A white-on-black high-contrast reading theme independent of the
  OS scheme: wanted?
- Q6 | Is 45% enough photo pane on a phone to compare a cell, or do users
  need a full-screen photo?
- Q7 | Done confirm only for 2+ parts: right threshold?
- Q8 | Default size step 2 (U6): too large for users who do not need it?
- Validate on device: hint thresholds, capture latency feel, OCR time,
  VoiceOver with long reader content, speech pause on iOS.

## 10. DESIGN.md additions (for the web developer to apply)

System, append: "Read mode adds a reader surface. Idea extension: the
photo stays tied to every word read from it; each unclear value points to
its spot on the photo with the `cam-lock` outline."

Tokens, Color roles, add:

| Role | Light | Dark | Use |
|---|---|---|---|
| `caution` | #8A4B00 (6.8:1 on white, 6.5:1 on bg, 6.2:1 on caution-tint) | #FCD34D (12.4:1 on bg, 10.1:1 on surface, 9.2:1 on caution-tint) | "unclear" word and dashed marker only |
| `caution-tint` | #FFF4D6 (`text` 16.3:1) | #3A2E0A (`text` 12.2:1) | Unclear word and cell fill, reader summary banner |

Rules, amend: "success, error and caution colors never decorate."

Type, add reader scale: `type-read-1` to `type-read-5` = 20, 24, 30, 36,
44px (1.25 to 2.75rem), line height 1.5, headings 1.2x weight 650;
default step 2.

Layout, add:

- Read guide fills the free band, width `min(92vw, 560px)`; Read has no
  Area control and OCRs only what the guide shows.
- Reader: full page on `bg`, reading column max 40em, sticky
  non-interactive top bar, bottom dock; column bottom padding equals dock
  height plus inset. Phone landscape and wide: one-row dock. Width
  >= 900px with a photo: persistent start-side photo pane at 45%.

Components, add:

- **Mode switch**: three segments `Barcode | Text | Read`.
- **Shutter** (Read mode, mode-row slot): 64px, full width in the 320px
  cap, white fill, 2px #0B1020 edge, camera icon and `Take photo` in
  #0B1020. Busy label `Taking photo`. Never disabled by quality hints.
- **Reading sheet**: result-sheet look; stage heading, 6px determinate
  bar, note, Cancel.
- **Read failure sheet**: `Couldn't read this`, cause line, primary
  `Take another photo` (or `Try again` for a crash), tertiary tips
  disclosure.
- **Reader dock**: status line, row 1 Smaller | Read aloud (primary) |
  Larger (Stop replaces Larger while speaking), row 2 Photo, Copy, Share,
  Save (Delete from History), Done as 64px labelled icon buttons on
  `surface`. Collapses row 2 behind `More` when taller than 35% of the
  viewport.
- **Unclear mark**: `caution-tint` fill, 2px dashed `caution` underline
  (word) or border (cell), visible `unclear` in cells, hidden
  `(unclear)` in text; a button to the photo when a photo exists.
- **Not read cell**: `not read`, `text-muted` italic, dash-in-circle icon.
- **Sentence highlight**: `accent-tint` fill plus 2px `accent` underline.
- **Photo pane**: #0B1020 ground, `object-fit: contain`, pinch zoom,
  `cam-lock` outline on the checked item, Previous/Next unclear.
- **History row, Read**: tag `Read` on `accent-tint`, sans title clamped
  to 2 lines, meta with parts and unclear count; tap opens the reader.

Rules, add:

- Read never shows a repaired, computed, or guessed value as confirmed;
  unclear values are labelled in text, not only marked.
- Reader text is real DOM text set with `textContent`; no image of text.
- The photo lives in memory only while the reader is open; it is never
  stored (U4).

Open items, add: Read decisions U1 to U7 pending user approval; speech
rate; high-contrast reading theme; hint thresholds from device photos.

## Unverified

- SUSPECTED: WebKit drops table semantics when CSS changes `display` on
  table elements, so the stacked reflow needs explicit ARIA roles
  (unverified recollection; check with VoiceOver).
- SUSPECTED: `speechSynthesis.pause()` is unreliable on iOS Safari, so
  cancel-and-resume-at-sentence may be needed (unverified recollection).
- SUSPECTED: per-sentence utterances play without audible gaps long
  enough to annoy listeners on iOS; not tested.
- SUSPECTED: mapping the visible guide to `takePhoto()` coordinates is
  reliable when the photo's aspect ratio differs from the stream's (A2).
- Not verified: the 3-segment switch fits at 200% text on a 320px-wide
  viewport without wrapping beyond two lines; no screens rendered (no UI
  exists yet).
- Not verified: whether a curved-surface failure cause can be detected
  (S5 row); engineering decides.
- Contrast ratios for `caution`, `caution-tint` and the highlight were
  computed with the WCAG 2.x relative-luminance formula this session;
  ratios for existing tokens are taken from DESIGN.md.
- No web search or documentation lookup run this session; platform
  behaviour claims rely on `31-read-architecture.md` sources (MDN
  browser-compat-data 8.1.12, accessed 2026-12-10) or are marked above.
- Checks not run: any device test, any screen reader test, any user test,
  Playwright screens.

## User approval (2026-12-10)

The user approved this design with every recommended default: U1 `Read`, U2 existing History tagged `Read`, U3 save on demand, U4 photo in memory only, U5 show raw read marked `unclear`, U6 24px step 2 of 5, U7 Clear all clears both. Cloud vision extension: not in the first release.
