# 01: UI/UX design (barcoda)

Mode: new design. Inputs: 00-brief.md (decisions and acceptance scenarios
1 to 15, fixed). No prior DESIGN.md or PRODUCT.md existed; both are written
by this step. Scenario numbers below are written as (S1) to (S15).

## 1. Brief read and dials

Designing: a camera-first scan-and-copy screen for phone users at a shelf,
desk, or label pile doing "get the text in this barcode onto my
clipboard", vibe quick and exact, on mobile web (iOS Safari 17+, Android
Chrome; desktop webcam secondary), design system new (DESIGN.md).

Surface mode: Operate for every screen. The start screen is Operate too:
it has one job (start the camera), not a pitch.

| Dial | Value | Reason |
|---|---|---|
| VARIANCE | 2 | A utility used in seconds; convention and predictable positions beat editorial tension. |
| DENSITY | 3 | Camera screen carries one guide, one status, three controls. History is the only list and stays airy for touch. |
| MOTION | 2 | Motion only for feedback (lock on a code, sheet arrives). Nothing animates while scanning. |

Unknown fields: app icon (TBD), history cap (TBD, 50 proposed).

## 2. Material, idea, information architecture, flow

### Material inventory

- Real: the live camera image; the decoded value and its format name;
  the detector's corner points for the found code; scan timestamps; the
  13 supported formats; the clipboard result (success or rejection);
  device capabilities (torch, camera count).
- Absent: logos, testimonials, usage numbers, illustrations, brand
  imagery. None is needed or invented. The screen is carried by the
  camera image, type, and the value itself.

### Subject inventory (things of the barcode world)

1. The human-readable line: digits printed under the bars.
2. The quiet zone: the blank margin a barcode needs to scan.
3. Shelf-edge price labels: white or yellow paper, black mono digits.
4. The check digit at the end of EAN and UPC codes.
5. Format names (EAN-13, Code 128, QR) printed on spec sheets.
6. The scanner beep and the laser line.
7. Label stock and thermal printer paper.
8. The aiming frame on handheld scanners.
9. The clipboard: where the value goes next (a search box, a sheet).
10. The constraint: glare, low light, curved cans, small codes.

### Idea

On this screen, the human-readable line printed under every barcode
becomes the result: the decoded value is set in monospace on a white
quiet-zone label, and the code that was read is outlined in shelf-label
yellow on the frozen frame.

Competitor test: put a typical scanner app in the sentence ("On a
generic QR scanner's screen, the human-readable line becomes..."). Most
scanners show the value as body text in a dialog or a toast and open
URLs. The label treatment and the outline on the frozen frame (showing
which code was read) are not the category default, so the idea holds,
but it is a light signature, as Operate mode calls for. The app name is
deliberately not part of the idea (working name, may change).

### Screens and states

| ID | Screen / state | Shows when |
|---|---|---|
| A | Start | First visit, or permission state unknown or "prompt" (S1, S2) |
| A2 | Starting camera | After Start tap or auto-start, until the first frame |
| B | Scanning | Stream running, detector running |
| B2 | Scanning hint | No result after `hint-delay` (8s) |
| C1 | Result, copied | Detection + clipboard write resolved (S4, S5) |
| C2 | Result, not copied | Detection + clipboard write rejected (S6) |
| C3 | Result, copy failed again | User tapped Copy and it was still rejected |
| D | History panel | History button (S10) |
| D0 | History empty | History has no entries |
| D1 | Clear confirm | Clear all tapped |
| D2 | History unavailable | localStorage blocked or throws |
| E1 | Camera access off | Permission denied (S7) |
| E2 | No camera | No video input devices (S8) |
| E3 | Needs secure connection | `isSecureContext` false (S8) |
| E4 | Browser can't use camera | `navigator.mediaDevices.getUserMedia` missing |
| E5 | Camera busy | `NotReadableError` / `AbortError` |
| E6 | Camera didn't start | Any other start failure |
| E7 | Scanner didn't load | Detector or polyfill wasm failed to load |
| F | Camera paused | Page returned from hidden and auto-resume failed (S13) |

### Flow

```
open URL
  |-- insecure context ------------------------------> E3
  |-- no getUserMedia --------------------------------> E4
  |-- permission query says "granted" ---> A2 (0 taps, S3)
  '-- otherwise --------------------------> A --[Start camera]--> A2 (1 tap)

A2 --ok--> B
A2 --NotAllowedError--> E1 --[Try again]--> A2
A2 --no device--> E2 ; --busy--> E5 ; --other--> E6
detector load fails (any time) --> E7 --[Reload]--> page reload

B --(8s, nothing)--> B2 (hint in status pill; still scanning)
B/B2 --detect--> freeze frame, vibrate, outline, write clipboard
        --resolved--> C1      --rejected--> C2
C2 --[Copy] ok--> C1 (status swaps, emphasis swaps)
C2 --[Copy] rejected--> C3
C1/C2/C3 --[Scan again] or Esc--> B (same stream, no new permission, S9)

B --[History]--> D (detection paused, stream kept)
D --[row tap]--> copy; row shows Copied / Couldn't copy
D --[Clear all]--> D1 --[Clear]--> D0 ; --[Cancel]--> D
D --[Back to scanning] / Esc / browser back--> B
A, E1, E2, E5, E6 --[History] (only if entries exist)--> D --close--> origin

page hidden (any state with a stream) --> stop all tracks
page visible: was B/B2 --> A2 auto-restart --fail--> F --[Resume camera]--> A2
              was C*  --> stay on result; camera restarts on Scan again
              was D   --> stay in D; camera restarts on close
```

Decisions inside the flow:
- History opens as a panel over the camera, not a new page. The stream
  stays open while it is visible (so closing is instant, S9) but
  detection pauses, so nothing scans behind the panel. History is pushed
  to `history.state` so Android back and the browser back button close it.
- From the result screen, the stream is kept but the video is frozen on
  the detection frame (paused element plus drawn outline). Scan again
  unpauses: no `getUserMedia` call, no permission prompt (S9).
- On a detection, choose the code closest to the frame center if several
  are found (proposal; open item).
- Detection runs on the full frame. The viewfinder is a guide, not a crop,
  so a code outside the corners still scans.

## 3. Design spec

### A. Start (message screen template)

```
+------------------------------------+
| (safe top)                         |
| barcoda                            |  plain-text wordmark, 17/600
|                                    |
|                                    |
|                                    |
| Scan a barcode.                    |  type-title, 2 lines
| Copy its text.                     |
| Product codes, QR codes, and       |  type-body, text-muted, 34ch max
| 11 more formats.                   |
|                                    |
| The camera image stays on this     |  type-small, text-muted
| device.                            |
| [         Start camera           ] |  primary, 56px, full width
| [            History             ] |  tertiary, only if history exists
| (safe bottom)                      |
+------------------------------------+
```

- Headline and body sit in the lower half, directly above the actions, so
  reading and tapping happen in one thumb zone. The top holds only the
  wordmark. No illustration (material inventory has none, and the next
  screen is the camera).
- Errors E1 to E7 and F reuse this template: headline, body, actions.

### B. Scanning

```
+------------------------------------+
| (safe top)                         |
|        ( Point at a barcode )      |  status pill, non-interactive
|                                    |
|      +--                    --+    |
|      |                        |    |  viewfinder corners, white
|                                    |  (guide only; full frame decodes)
|      |                        |    |
|      +--                    --+    |
|                                    |
|       live video, full bleed       |
|                                    |
|  ( o )        ( = )        ( <> )  |  48px circles, 64px hit areas
|  Light       History       Switch  |  13/600 labels
| (safe bottom)                      |
+------------------------------------+
```

- Visually hidden h1 "Scanner". Video `object-fit: cover`, muted,
  `playsinline`, no controls, `aria-hidden="true"`.
- Bottom bar: three fixed slots. Light (left) appears only when the track
  reports torch support (S11). Switch (right) appears only when more than
  one video input exists (S12); it cycles cameras, rear first. History
  stays centered in every case.
- A 120px rgba(0,0,0,0.55) to transparent scrim is not used (banned
  gradient); instead each control has its own dark circle and the pill
  has its own fill, so contrast holds on any image.

### C. Result sheet (C1 copied, C2 not copied)

```
+------------------------------------+
|  frozen frame, dimmed 40%          |
|      [yellow outline around code]  |
|                                    |
+------------------------------------+
|  ( EAN-13 )                        |  format tag = sheet heading
|  +------------------------------+  |
|  | 4006381333931                |  |  white label, mono 28/500
|  +------------------------------+  |
|  [check] Copied to clipboard       |  C1: success. C2: "Not copied yet.
|                                    |      Tap Copy." in text-muted
|  [   Copy    ]  [  Scan again  ]   |  C1: Copy secondary, Scan again primary
|  (safe bottom)                     |  C2: Copy primary, Scan again secondary
+------------------------------------+
```

- The sheet takes its content height (min 40vh, max 85vh). The value
  label scrolls internally past 40vh, so long QR payloads never push the
  actions off screen.
- Copy and Scan again keep fixed positions. Only fill and border swap, so
  a thumb that learned the layout never hits the wrong button.
- URLs: shown as plain text in the label, never a link (S5). No extra
  "Open" action.
- The value is selectable text, the fallback when every clipboard write
  fails (C3 status says so).
- Bottom bar and video are `inert` while the sheet is open.

### D. History panel

```
+------------------------------------+
| (safe top)                         |
| History                            |  h2, type-heading
| 12 scans on this device            |  type-small, text-muted
|------------------------------------|
| 4006381333931                      |  row button, mono 17/500, 2-line clamp
| EAN-13, Today 14:02                |  meta, text-muted
|------------------------------------|
| https://example.org/menu?table=4   |
| QR code, Today 13:40               |
|------------------------------------|
| ...                                |  list scrolls; bottom padding = action
|                                    |  row height + safe area
| [ Clear all ]  [ Back to scanning ]|  tertiary (error color) | primary
| (safe bottom)                      |
+------------------------------------+
```

- Full-screen panel on `bg`. Actions at the bottom (thumb zone); the top
  holds only the title and count.
- Row tap copies that value (a user gesture, so it should succeed on
  iOS). The meta line swaps to "Copied" (success color, check icon) for
  2s, or "Couldn't copy" (error) and stays until next tap.
- Times use `Intl.DateTimeFormat` in the user's locale: "Today 14:02",
  "Yesterday 09:15", "8 Dec 14:02".
- D1: the action row is replaced in place by "Clear all 12 scans? This
  can't be undone." with Cancel and Clear. Focus moves to Cancel.
- D0: "No scans yet." plus one line of helper text, centered vertically
  in the list area; Clear all is hidden; Back to scanning stays.
- D2: one notice at the top of the list area; list hidden.

### Type scale, color, spacing

Defined as tokens in section 8 (DESIGN.md). Summary: system sans for UI,
system mono for values; scale 13/15/17/20/28; 4px spacing base; neutral
ramp with a single accent #FFD23F (shelf-label yellow) as a fill with
near-black text in both modes; success and error reserved for copy status
and errors.

### Component states

| Component | Default | Hover (desktop) | Focus | Active | Disabled | Loading | Error |
|---|---|---|---|---|---|---|---|
| Primary button | accent fill, ink label | #F2C52E | 3px focus ring, 2px offset | #E6B91F, scale 0.98 | 40% opacity | label text changes ("Starting camera") and button is `aria-disabled` | n/a, errors go to the status line or a message screen |
| Secondary button | 1.5px border, transparent | divider fill | focus ring | divider fill | 40% opacity | n/a | n/a |
| Camera control | dark circle, white icon + label | circle 70% black | camera focus ring | circle 80% black | hidden, never shown disabled | n/a | n/a |
| Light toggle | off: as above, label "Light" | same | same | same | hidden if unsupported | n/a | if `applyConstraints` fails: stays off, status pill "Light not available" for 2s |
| History row | surface | divider fill | inset focus ring | divider fill | n/a | n/a | meta shows "Couldn't copy" in error color |
| Value label | white, ink | none | selection only | n/a | n/a | n/a | n/a |

## 4. Interaction and motion

| Moment | Motion | Communicates |
|---|---|---|
| Code detected | Corners turn yellow and contract 6px (120ms); video freezes; yellow outline drawn on the code; `navigator.vibrate(40)` where supported | "Got it", and which code was read when several are in view |
| Result arrives | Sheet slides up from bottom (200ms ease-out), frame dims | The camera has stopped; the answer is here |
| Copy status change | Status text and icon cross-fade (120ms); button emphasis swaps | The clipboard state changed |
| Scan again | Sheet slides down (200ms ease-in), corners reset to white | Back to live scanning |
| History open/close | Panel slides up/down (200ms) | A layer over the camera, which is still there |
| Row copied | Meta text swaps to "Copied" for 2s | Which row was copied |
| Scanning | Nothing moves | A moving laser line would imply the user must align to it; detection is full frame |

Reduced motion: slides become 120ms fades, corner contraction becomes an
instant color change, the button press scale is dropped. Vibration stays
(haptic, not visual) unless the OS disables it.

Keyboard: Tab order follows visual order. Esc on the result sheet = Scan
again; Esc in history = Back to scanning. Enter/Space activate buttons.

Focus management:
- Camera starts (A2 to B): focus to the hidden h1 "Scanner".
- Result: focus to the emphasized button (C1: Scan again, C2: Copy). The
  live region carries the value and status.
- Scan again: focus to h1 "Scanner".
- History open: focus to h2 "History". Close: back to the History button.
- Message screens: focus to the h1 headline on arrival.

## 5. Responsive behavior and states

- Compact (< 600px): full-bleed video, layouts as drawn.
- Wide (>= 600px, desktop): 480px centered column; video fills the column
  height; result sheet and history panel stay inside the column. Mirrored
  preview is not applied (front webcams would show text reversed in the
  outline; keep the image unmirrored for a scanner).
- Landscape phone (height < 560px): sheet caps at 85vh and scrolls; bottom
  bar unchanged; viewfinder uses 60vh height basis. Not optimized beyond
  "does not break".
- Safe areas: see DESIGN.md Layout. The bottom bar, result action row,
  and history action row each add `env(safe-area-inset-bottom)`; the
  status pill adds the top inset.
- Text zoom to 200%: value label wraps; sheet scrolls; buttons grow in
  height, never truncate labels.

State coverage:
- Empty: D0 (history), A (first visit is the app's empty state).
- Loading: A2 "Starting camera" (button label changes, `aria-busy`), B2
  hint after 8s with nothing found. Detector wasm loading happens during
  A2; if it outlasts the camera start, the pill reads "Loading scanner".
- Error: E1 to E7, C3, D2, light failure, row copy failure.
- Success: C1, row "Copied", "History cleared" announcement.

## 6. Accessibility

- Contrast: every text pair in DESIGN.md is computed at 4.5:1 or more;
  controls at 3:1 or more. Accent yellow vs light `bg` is 1.3:1, so light
  mode primary buttons carry a 1.5px near-black edge; the label inside is
  12.3:1.
- Over video: all text and icons sit on their own 55% black fill, so
  contrast does not depend on the camera image (still verify on bright
  scenes, see Unverified).
- Meaning not by color alone: copy status has text and icon; torch has
  `aria-pressed` and label text change; emphasis swap is backed by the
  status text.
- Live region: one visually hidden `role="status"` (`aria-live="polite"`,
  `aria-atomic="true"`) for all announcements in the strings table. Error
  screens do not use the live region; their headline receives focus.
- Targets: 48 x 48 minimum, 64 x 64 on the camera bar.
- Video is `aria-hidden`; the scanner region is described by the h1 and
  status pill text.
- Long digit strings: screen readers may read 13 digits as one large
  number. Character-by-character review is available via normal reading
  commands; do not inject spaces into the copied value (open question).
- `inert` on content behind the result sheet and history panel.
- Hand to accessibility audit: VoiceOver on iOS Safari and TalkBack on
  Android Chrome for the full flow (start, permission, result, copy,
  history, clear); keyboard-only on desktop; 200% text zoom; Windows
  forced colors (focus ring and borders must survive); reduced motion;
  contrast of camera chrome over bright scenes; focus order when the
  sheet opens.

## 7. Open questions and what to validate

Open questions (for the product owner):
1. History cap: 50 proposed. Confirm or change.
2. Several codes in frame: closest to center proposed. Alternative: show
   a picker. Confirm.
3. Dark mode keeps the white value label (signature, but bright at
   night). Keep, or use `surface` in dark mode?
4. Should a screen reader hear long numeric values digit by digit (adds
   a separate spoken string), or as the browser reads them?

Validate with real users and devices (no testing has been done):
- Whether people expect the camera to auto-resume after a copy instead of
  tapping Scan again (the brief fixes "Scan again"; watch for friction).
- How often iOS rejects the auto-copy in practice, and whether users find
  the C2 Copy button at once.
- Whether the 8s hint arrives too early or late.
- Whether the permission-recovery text matches current iOS and Android
  settings screens.
- Reach of the bottom bar on large phones held one-handed, both hands.

## 8. DESIGN.md

The standalone copy is /home/mark/Code/barcoda/DESIGN.md. Its full text
follows, with headings demoted to fit under this section.

### DESIGN.md content

Locked design system for barcoda. Design within it; propose changes here
before building something that departs from it. Product truth (audience,
job, voice, constraints) lives in PRODUCT.md. Full rationale, wireframes,
and the interface-strings table: docs/product-interface/01-uiuxdesigner.md.

### System

- Surface kind: single-purpose mobile web app, Operate mode. The camera
  view is the main screen.
- Direction: a camera-first tool that gets out of the way. Dark camera
  chrome, light or dark sheets, one shelf-label yellow accent, the decoded
  value printed in monospace on a white label.
- Idea: on this screen, the human-readable line printed under every
  barcode becomes the result: the decoded value is set in monospace on a
  white quiet-zone label, and the code that was read is outlined in
  shelf-label yellow on the frozen frame.
- Dials: VARIANCE 2, DENSITY 3, MOTION 2.
- The app name is not part of the visual identity. It appears only as
  plain text from the `app-name` token.

### Tokens

#### Identity

| Token | Value |
|---|---|
| `app-name` | `barcoda` (all lowercase; the only place the name is defined; strings use `{appName}`) |

#### Color roles

All pairs checked with the WCAG 2.x relative-luminance formula (ratios in
parentheses, against the background named).

| Role | Light | Dark | Use |
|---|---|---|---|
| `bg` | #F6F6F3 | #111315 | Page background (start, error, history screens) |
| `surface` | #FFFFFF | #1C1F22 | Result sheet, history panel |
| `text` | #16181A (16.4:1 on bg) | #EDEEEA (16.0:1 on bg) | Body and headings |
| `text-muted` | #5C6166 (5.8:1 on bg) | #9DA2A6 (6.4:1 on surface) | Meta, helper text |
| `border-control` | #8A8F94 (3.3:1 on white) | #6B7075 (3.3:1 on surface) | Secondary button outlines |
| `divider` | #E2E3DF | #2A2E32 | Row separators only (decorative, not load-bearing) |
| `accent` | #FFD23F | #FFD23F | Primary button fill, detected-code outline, viewfinder lock |
| `on-accent` | #16181A (12.3:1 on accent) | #16181A | Text and icons on accent |
| `accent-edge` | #16181A, 1.5px | none | Primary button outline in light mode (accent vs bg is only 1.3:1) |
| `label-paper` | #FFFFFF | #FFFFFF | Value label background, both modes |
| `label-ink` | #16181A (17.8:1) | #16181A | Value text on the label |
| `success` | #1D7A3A (5.4:1 on white) | #7BD88F (9.5:1 on surface) | "Copied" status text and icon only |
| `error` | #B3261E (6.5:1 on white) | #FF8A80 (7.3:1 on surface) | Error text, destructive action only |
| `focus-ring` | #16181A | #FFD23F (11.5:1 on surface) | 3px ring, 2px offset |
| `camera-chrome` | #FFFFFF on rgba(0,0,0,0.55) | same | Text and icons over video |
| `camera-focus-ring` | 3px #FFFFFF inside 2px #000000 | same | Focus over video |
| `frozen-dim` | rgba(0,0,0,0.40) | same | Dims the frozen frame behind the result sheet |

Rules: success and error colors never decorate. Accent never carries
meaning alone; every accent state also changes text or shape. No pure
black text, no gradients, no glow.

#### Type

- Sans: `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`
- Mono: `ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, "Roboto Mono", "Liberation Mono", monospace`
- No web fonts are loaded (no third-party requests, no font files).
- Use `font-variant-numeric: tabular-nums` on the mono value and times.

| Token | Size / line height | Weight | Family | Use |
|---|---|---|---|---|
| `type-value-lg` | 28 / 36 | 500 | mono | Result value up to 24 characters |
| `type-value` | 20 / 28 | 500 | mono | Result value over 24 characters |
| `type-title` | 28 / 34 | 650 | sans | Start and error headlines, tracking -0.01em |
| `type-heading` | 20 / 26 | 600 | sans | Sheet and panel headings |
| `type-body` | 17 / 24 | 400 | sans | Body, button labels (600) |
| `type-row-value` | 17 / 24 | 500 | mono | History row value |
| `type-small` | 15 / 20 | 400 | sans | Meta, helper, status line |
| `type-control-label` | 13 / 16 | 600 | sans | Labels under bottom-bar icons, format tag |

Text sizes in rem so they follow browser text zoom; minimum rendered body
size 17px.

#### Spacing

4px base: `space-1` 4, `space-2` 8, `space-3` 12, `space-4` 16,
`space-5` 24, `space-6` 32, `space-7` 48. Screen side padding `space-4`
(16). Gap between stacked actions `space-3` (12).

#### Radii

`radius-label` 6 (the value label: a printed label, not a card),
`radius-control` 14 (buttons), `radius-sheet` 20 (top corners of sheets),
`radius-pill` 999 (status pill, format tag).

#### Elevation

One level only: `shadow-sheet` = `0 -8px 24px rgba(0,0,0,0.25)` on sheets
that sit over video. Nothing else casts a shadow. No border plus shadow on
the same element.

#### Motion

| Token | Value | Use |
|---|---|---|
| `dur-fast` | 120ms | Viewfinder lock, button press, status text swap |
| `dur-base` | 200ms | Sheet and panel enter/exit |
| `ease-out` | cubic-bezier(0.2, 0, 0, 1) | Enter |
| `ease-in` | cubic-bezier(0.4, 0, 1, 1) | Exit |
| `status-hold` | 2000ms | How long a history row shows "Copied" before reverting |
| `hint-delay` | 8000ms | Scanning time with no result before the help hint shows |

Reduced motion (`prefers-reduced-motion: reduce`): no translation or
scaling; sheets and panels fade over `dur-fast`; viewfinder lock is an
instant color change. Haptic vibration still fires (not visual motion).

### Layout

- Grid: single column. Phone: full viewport. Viewport width 600px and up:
  480px column centered, video fills the column, `bg` around it.
- Breakpoints: `compact` < 600px wide (primary), `wide` >= 600px. Height
  < 560px (landscape phone): sheets cap at 85vh and scroll; bottom bar
  stays. Portrait is the designed orientation; landscape must not break.
- Safe areas: `viewport-fit=cover`. Top chrome padding
  `max(space-3, env(safe-area-inset-top))`; bottom bar and sheet action
  rows add `env(safe-area-inset-bottom)`; side padding adds left/right
  insets. Scrollable panels get bottom padding equal to the action row
  height plus inset so the last row is never covered.
- Thumb zone: every control on the camera, result, and history screens
  sits in the bottom 40% of the screen. The top area holds only
  non-interactive status.
- Viewfinder guide: 78vw wide (max 360px), 0.75 aspect (height = 0.75 x
  width), centered horizontally, vertical center at 42% of viewport
  height. It is a guide only: decode the full frame.

### Components

All interactive targets at least 48 x 48 CSS px (WCAG 2.2 SC 2.5.8 needs
24; 48 follows the larger Android guideline and clears Apple's 44pt).

- **Button, primary**: 56px tall, `radius-control`, `accent` fill,
  `on-accent` label `type-body` 600, light mode adds `accent-edge`.
  States: hover (desktop) fill darkens 6% (#F2C52E); focus `focus-ring`;
  active fill #E6B91F and scale 0.98 (no scale under reduced motion);
  disabled 40% opacity, not focusable only when the action is truly
  unavailable; loading shows label text change (no spinner-only state).
- **Button, secondary**: 56px, transparent fill, 1.5px `border-control`,
  `text` label. Same state rules.
- **Button, tertiary (text)**: 48px tall, no border, `text` label 600,
  underline on hover. Destructive tertiary uses `error` color.
- **Camera control (bottom bar)**: 64 x 64 hit area, 24px line icon in a
  48px circle of rgba(0,0,0,0.55), `type-control-label` below in white.
  Torch is a toggle with `aria-pressed`; pressed state fills the circle
  `accent` with `on-accent` icon and the label changes "Light" to
  "Light on". Hidden (not disabled) when unsupported; slots keep fixed
  positions (left torch, center history, right switch).
- **Status pill**: over video, top center below the safe area, rgba(0,0,0,
  0.55) fill, white `type-small`, `radius-pill`. Non-interactive.
- **Viewfinder**: four 28px L-shaped corners, 4px stroke, white. Lock
  state: corners turn `accent` and contract 6px inward over `dur-fast`.
- **Detected outline**: polygon from the detector's corner points, 4px
  `accent` stroke with 2px #16181A outer stroke, drawn on the frozen
  frame. Skip it if corner points are missing.
- **Value label**: `label-paper` block, `radius-label`, padding 16/16,
  `label-ink` mono value, `user-select: text`, wraps with
  `overflow-wrap: anywhere`, max height 40vh then scrolls inside.
- **Format tag**: pill, 1.5px `border-control`, `type-control-label`, text
  is the format name. Doubles as the sheet heading text.
- **Status line**: icon (16px) + `type-small` text. Copied: `success`
  check. Not copied: `text-muted` info icon. Failed: `error` icon.
- **Result sheet**: `surface`, `radius-sheet` top corners, `shadow-sheet`,
  bottom-anchored, padding 16 + safe area. Contents top to bottom: format
  tag, value label, status line, action row (Copy | Scan again, equal
  widths, 12px gap).
- **History row**: full-width button, min 64px tall, padding 12/16, value
  `type-row-value` clamped to 2 lines, meta line `type-small`
  `text-muted` ("QR code, Today 14:02"). States: hover `divider` fill;
  focus ring inset; copied state swaps meta for `success` "Copied" for
  `status-hold`.
- **Confirm bar**: replaces the history action row in place: question
  text, then Cancel (secondary) and Clear (secondary with `error` label
  and border).
- **Message screen** (start, errors, paused): `bg`, wordmark top-left
  (`type-body` 600, plain text), headline `type-title`, body `type-body`
  max 34ch, actions pinned to the bottom (primary above tertiary).

### Rules

- One primary action per screen. Copy and Scan again swap emphasis; they
  never swap position.
- Never show "Copied" unless `navigator.clipboard.writeText` resolved.
- Never render a decoded value as a link and never navigate to it.
- No third-party requests: no web fonts, CDNs, icon fonts, or analytics.
  Icons are inline SVG drawn for this project, 24px grid, 2px stroke.
- No emoji or Unicode glyphs as icons.
- Banned: gradients, glassmorphism, glows, tinted icon squares, eyebrow
  labels, decorative illustrations, splash screens, onboarding carousels.
- Meaning never by color alone: every state change also changes text,
  icon shape, or `aria-pressed`.
- Every screen has a single h1 (visually hidden on the camera screen).

### Open items

- History cap: proposed 50 entries, TBD by product owner.
- Platform permission-recovery wording (iPhone and Android settings
  paths) needs checking on current devices before release.
- Dark-mode white value label: verify glare is acceptable at night on a
  real device; fallback is `surface` + `text` in dark mode.
- App icon and favicon: TBD (graphic designer).
- Choice when several codes are in frame: proposed "closest to frame
  center"; TBD with engineering.

## Interface strings

Voice: plain, short, direct. `{appName}` comes from the `app-name` token
(currently "barcoda"); no other string hard-codes the name. Placeholders
in braces are filled at runtime. English only.

### Global

| ID | Where | Text |
|---|---|---|
| APP_NAME | Token, wordmark, title | barcoda |
| DOC_TITLE | `<title>` | {appName}: scan a barcode, copy the text |
| META_DESC | `<meta name="description">` | Scan a barcode with your phone camera and copy its text. Works offline in your browser. Nothing leaves your device. |
| H1_SCANNER | Visually hidden h1, screen B | Scanner |
| LIVE_REGION_LABEL | none (live region has no label) | n/a |

### Format names (from BarcodeDetector format strings)

| Format string | Display |
|---|---|
| ean_13 | EAN-13 |
| ean_8 | EAN-8 |
| upc_a | UPC-A |
| upc_e | UPC-E |
| code_128 | Code 128 |
| code_39 | Code 39 |
| code_93 | Code 93 |
| itf | ITF |
| codabar | Codabar |
| qr_code | QR code |
| data_matrix | Data Matrix |
| pdf417 | PDF417 |
| aztec | Aztec |
| anything else | Barcode |

### A. Start, A2 Starting

| ID | Where | Text |
|---|---|---|
| START_TITLE | h1 | Scan a barcode. Copy its text. |
| START_BODY | Body | Product codes, QR codes, and 11 more formats. |
| START_PRIVACY | Small text | The camera image stays on this device. |
| START_BTN | Primary button | Start camera |
| START_BTN_BUSY | Primary button while starting | Starting camera |
| HISTORY_LINK | Tertiary button (only if history has entries) | History |
| LIVE_CAMERA_ON | Live region, when stream starts | Camera on. Point at a barcode. |

### B. Scanning

| ID | Where | Text |
|---|---|---|
| PILL_SCANNING | Status pill | Point at a barcode |
| PILL_LOADING | Status pill while decoder loads | Loading scanner |
| PILL_HINT | Status pill after 8s, no result | Hold steady, a hand's width away |
| PILL_HINT_LIGHT | Status pill after 8s, torch available | Hold steady. Try the light if it's dark. |
| PILL_LIGHT_FAIL | Status pill, 2s | Light not available |
| CTRL_LIGHT | Torch label, off | Light |
| CTRL_LIGHT_ON | Torch label, on | Light on |
| CTRL_LIGHT_ARIA | Torch `aria-label` (with `aria-pressed`) | Flashlight |
| CTRL_HISTORY | History label | History |
| CTRL_HISTORY_ARIA | History `aria-label` | History, {count} scans |
| CTRL_SWITCH | Switch label | Switch |
| CTRL_SWITCH_ARIA | Switch `aria-label` | Switch camera |
| LIVE_SWITCHED | Live region | Camera {n} of {total}. |

### C. Result

| ID | Where | Text |
|---|---|---|
| RESULT_HEADING | Sheet heading (format tag) | {format} |
| RESULT_HEADING_SR | Visually hidden prefix on heading | Scanned |
| STATUS_COPIED | Status line, C1 | Copied to clipboard |
| STATUS_NOT_COPIED | Status line, C2 | Not copied yet. Tap Copy. |
| STATUS_COPY_FAILED | Status line, C3 | Couldn't copy. Select the text and copy it. |
| BTN_COPY | Button | Copy |
| BTN_COPY_ARIA | Button `aria-label` | Copy {format} value |
| BTN_SCAN_AGAIN | Button | Scan again |
| LIVE_RESULT_COPIED | Live region, C1 | {format} scanned: {value}. Copied to clipboard. |
| LIVE_RESULT_NOT_COPIED | Live region, C2 | {format} scanned: {value}. Not copied. Use the Copy button. |
| LIVE_COPY_OK | Live region, after Copy tap succeeds | Copied to clipboard. |
| LIVE_COPY_FAIL | Live region, after Copy tap fails | Couldn't copy. Select the text and copy it. |

For values over 200 characters, live messages use "{format} scanned,
{length} characters." instead of reading the whole value
(LIVE_RESULT_LONG: "{format} scanned, {length} characters. Copied to
clipboard." / "... Not copied. Use the Copy button.").

### D. History

| ID | Where | Text |
|---|---|---|
| HISTORY_TITLE | h2 | History |
| HISTORY_COUNT | Subtitle | {count} scans on this device |
| HISTORY_COUNT_ONE | Subtitle, 1 entry | 1 scan on this device |
| HISTORY_ROW_META | Row meta | {format}, {time} |
| HISTORY_ROW_HINT | Row `aria-describedby` text (visually hidden, shared) | Tap to copy |
| HISTORY_ROW_COPIED | Row meta, 2s | Copied |
| HISTORY_ROW_FAILED | Row meta | Couldn't copy |
| TIME_TODAY | Time prefix | Today {time} |
| TIME_YESTERDAY | Time prefix | Yesterday {time} |
| BTN_CLEAR_ALL | Tertiary, error color | Clear all |
| BTN_BACK_TO_SCAN | Primary | Back to scanning |
| BTN_BACK_TO_SCAN_FROM_MSG | Primary, when opened from a message screen | Close |
| CONFIRM_CLEAR | Confirm bar text | Clear all {count} scans? This can't be undone. |
| CONFIRM_CLEAR_ONE | Confirm bar text, 1 entry | Clear 1 scan? This can't be undone. |
| BTN_CANCEL | Confirm bar | Cancel |
| BTN_CLEAR | Confirm bar, destructive | Clear |
| HISTORY_EMPTY_TITLE | D0 | No scans yet. |
| HISTORY_EMPTY_BODY | D0 | Your scans show up here, newest first. They stay on this device. |
| HISTORY_OFF_TITLE | D2 notice | History is off. |
| HISTORY_OFF_BODY | D2 notice | This browser is blocking storage, so scans can't be saved. Scanning and copying still work. |
| LIVE_ROW_COPIED | Live region | Copied to clipboard. |
| LIVE_ROW_FAILED | Live region | Couldn't copy. |
| LIVE_CLEARED | Live region | History cleared. |

### E and F. Message screens

| ID | Where | Text |
|---|---|---|
| E1_TITLE | h1 | Camera access is off |
| E1_BODY | Body | {appName} needs the camera to scan. Allow camera access for this site in your browser settings, then tap Try again. |
| E1_IOS | Body, iPhone only | On iPhone: in Safari, open the page menu in the address bar, tap Website Settings, and set Camera to Allow. |
| E1_ANDROID | Body, Android only | On Android: in Chrome, tap the icon left of the address, tap Permissions, and turn on Camera. |
| E1_OS | Small text | If that doesn't work, check that the browser is allowed to use the camera in your phone's settings. |
| E2_TITLE | h1 | No camera found |
| E2_BODY | Body | This device has no camera {appName} can use. Connect one, or open this page on your phone. |
| E3_TITLE | h1 | This page needs a secure connection |
| E3_BODY | Body | Browsers only allow the camera on secure pages. Open this page with an address that starts with https://. |
| E4_TITLE | h1 | This browser can't use the camera |
| E4_BODY | Body | Open this page in Safari on iPhone or Chrome on Android. |
| E5_TITLE | h1 | Camera is busy |
| E5_BODY | Body | Another app or tab may be using the camera. Close it, then tap Try again. |
| E6_TITLE | h1 | Camera didn't start |
| E6_BODY | Body | Tap Try again. If it keeps failing, reload the page. |
| E7_TITLE | h1 | Scanner didn't load |
| E7_BODY | Body | Check your connection, then reload the page. |
| F_TITLE | h1 | Camera paused |
| F_BODY | Body | The camera stops when you leave the page. |
| BTN_TRY_AGAIN | Primary (E1, E2, E5, E6) | Try again |
| BTN_RELOAD | Primary (E7) | Reload |
| BTN_RESUME | Primary (F) | Resume camera |
| LIVE_PAUSED | Live region, on hidden (heard on return if queued; harmless if not) | Camera paused. |

E3 and E4 have no primary action (nothing on the page can fix them);
History shows as the only button when entries exist.

## Unverified

Unverified: no device, browser, or user testing was possible in this
step (no real phone camera here); all scenario behavior is designed, not
observed. Specifically not verified: (1) iOS Safari's rejection of
clipboard writes after a non-gesture detection and the success of the
Copy-button write; (2) `navigator.vibrate` support (expected absent on
iOS Safari, recalled, not checked); (3) Permissions API `camera` query
support on iOS Safari 17+, which the zero-tap return visit depends on
(fallback is the one-tap Start screen); (4) torch support detection on
both platforms; (5) the exact permission-recovery paths in E1_IOS and
E1_ANDROID: Google's Chrome help describes tapping the icon left of the
address, then site settings (support.google.com/chrome/answer/114662,
accessed 2026-12-09, page covers Chrome generally); the iPhone path
comes from third-party guides only, since the Apple pages found cover
Safari on Mac; (6) camera-chrome contrast over very bright scenes;
(7) glare of the white value label in dark mode; (8) WCAG 2.2 SC 2.5.8
(24 x 24 CSS px minimum target) is quoted from the role brief, not
re-checked this session; (9) contrast ratios were computed with the WCAG
relative-luminance formula, not measured on rendered pixels.
