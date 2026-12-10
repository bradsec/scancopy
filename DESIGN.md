# DESIGN

Locked design system for scancopy. Design within it; propose changes here
before building something that departs from it. Product truth (audience,
job, voice, constraints) lives in PRODUCT.md. Full rationale, wireframes,
and the interface-strings table: docs/product-interface/01-uiuxdesigner.md.

## System

- Surface kind: single-purpose mobile web app, Operate mode. The camera
  view is the main screen.
- Direction: a camera-first tool that gets out of the way. Dark camera
  chrome, slate light or dark sheets, one yellow accent, the decoded
  value printed in monospace on a white label.
- Idea: on this screen, the human-readable line printed under every
  barcode becomes the result: the decoded value is set in monospace on a
  white quiet-zone label, and the code that was read is outlined in
  yellow on the frozen frame.
- Dials: VARIANCE 2, DENSITY 3, MOTION 2.
- The app name is not part of the visual identity. It appears only as
  plain text from the `app-name` token.

## Tokens

### Identity

| Token | Value |
|---|---|
| `app-name` | `scancopy` (all lowercase; the only place the name is defined; strings use `{appName}`) |

### Color roles

All pairs checked with the WCAG 2.x relative-luminance formula (ratios in
parentheses, against the background named).

| Role | Light | Dark | Use |
|---|---|---|---|
| `bg` | #F8FAFC | #0F172A | Page background (start, error, history screens) |
| `surface` | #FFFFFF | #1E293B | Result sheet, history panel |
| `text` | #0F172A (17.1:1 on bg) | #F1F5F9 (13.4:1 on surface) | Body and headings |
| `text-muted` | #475569 (7.2:1 on bg, 6.85:1 on accent-tint) | #94A3B8 (5.7:1 on surface, 4.94:1 on accent-tint) | Meta, helper text |
| `border-control` | #64748B (4.8:1 on white, 4.3:1 on tints) | #64748B (3.1:1 on surface) | Input and secondary button outlines |
| `divider` | #E2E8F0 | #334155 | Row separators only (decorative, not load-bearing) |
| `accent` | #FFD23F (1.44:1 on surface; dark edge defines controls) | #FFD23F (10.13:1 on surface) | Primary button and checked switch fill |
| `accent-hover` / `accent-active` | #F2C52E / #E6B91F (`on-accent` 10.85:1 / 9.60:1) | same | Primary button states |
| `accent-tint` | #FFF4C4 (`text` 16.14:1) | #3B321C (`text` 11.55:1) | Active recent row, Text history tag, option hover |
| `on-accent` | #16181A (12.33:1 on accent) | same | Text and icons on accent |
| `accent-edge` | #16181A (17.80:1 on surface) | #FFD23F (10.13:1 on surface) | Primary button and Active tag edge; checked switch track |
| `accent-indicator` | #806200 (4.65:1 on divider) | #FFD23F (7.17:1 on divider) | Panel progress fill |
| `label-paper` | #FFFFFF | #FFFFFF | Value label background, both modes |
| `label-ink` | #0F172A (17.9:1) | #0F172A | Value text on the label |
| `success` | #1D7A3A (5.2:1 on bg) | #7BD88F (8.4:1 on surface) | "Copied" status text and icon only |
| `error` | #BE123C (6.3:1 on white, 5.7:1 on error-tint) | #FB7185 (5.4:1 on surface, 5.8:1 on error-tint) | Error text, destructive action only |
| `error-tint` | #FFF1F2 (`text` 16.3:1) | #3F1525 (`text` 14.3:1) | Pattern remove row and History clear confirmation |
| `error-fill` | #E11D48 (white 4.7:1); hover #BE123C (6.3:1), active #9F1239 (8.0:1) | same | Destructive confirm fill with white text |
| `focus-ring` | #16181A (17.01:1 on bg, 16.10:1 on accent-tint) | #FFD23F (10.13:1 on surface, 8.77:1 on accent-tint) | 3px ring, 2px offset |
| `cam-accent` | #FFD23F with `on-cam-accent` #16181A (12.33:1); 3.28:1 against black chrome over white video | same | Selected mode segment, pressed Scan area/Light circle, camera progress bar |
| `cam-lock` | #FFD23F (14.54:1 on black) with a #16181A edge | same | Viewfinder lock corners and the detected-code outline over video |
| `camera-chrome` | #FFFFFF on rgba(0,0,0,0.55) | same | Text and icons over video |
| `camera-focus-ring` | 3px #FFFFFF inside 2px #000000 | same | Focus over video |
| `frozen-dim` | rgba(0,0,0,0.40) | same | Dims the frozen frame behind the result sheet |

The yellow fill alone is 1.44:1 on a light surface; required control edges
use `accent-edge`. The panel progress bar uses `accent-indicator` on light
surfaces. `on-accent` text remains above 9:1 in all button states.

Rules: success and error colors never decorate. Accent never carries
meaning alone; every accent state also changes text or shape. No pure
black text, no gradients, no glow.

### Type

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

### Spacing

4px base: `space-1` 4, `space-2` 8, `space-3` 12, `space-4` 16,
`space-5` 24, `space-6` 32, `space-7` 48. Screen side padding `space-4`
(16). Gap between stacked actions `space-3` (12).

### Radii

`radius-label` 6 (the value label: a printed label, not a card),
`radius-control` 14 (buttons), `radius-sheet` 20 (top corners of sheets),
`radius-pill` 999 (status pill, format tag).

### Elevation

One level only: `shadow-sheet` = `0 -8px 24px rgba(0,0,0,0.25)` on sheets
that sit over video. Nothing else casts a shadow. No border plus shadow on
the same element.

### Motion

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

## Layout

- Grid: single column. A fixed app shell fills the available viewport without
  document scrolling. Message content, result sheet, and history panel use a
  centered 480px cap on phones and 420px on wider screens. Camera controls
  use a centered 320px cap on wider screens.
- Read opens a full-screen reader with a fixed title and action dock. Its
  reading column scrolls independently, uses semantic headings, paragraphs and
  printed-number lists, and starts at 24px body text. Smaller and Larger span
  20px to 44px in five remembered steps. Unclear words get a dashed underline.
- Breakpoints: `compact` < 600px wide (primary), `wide` >= 600px. Height
  < 560px (landscape phone): sheets cap at 85dvh and scroll; bottom bar
  stays. Portrait is the designed orientation; landscape must not break.
- Safe areas: `viewport-fit=cover`; the standalone status bar uses `default`
  so the webview starts below opaque system chrome. Top chrome padding
  `max(space-3, env(safe-area-inset-top))`; bottom bar and sheet action
  rows add `env(safe-area-inset-bottom)`; side padding adds left/right
  insets. Scrollable panels get bottom padding equal to the action row
  height plus inset so the last row is never covered.
- Thumb zone: every control on the camera, result, and history screens
  sits in the bottom 40% of the screen. The top area holds only
  non-interactive status.
- Viewfinder guide: Barcode is 78vw wide (max 360px); Text is
  `min(90vw, 420px)` wide. Both center horizontally. The guide centers
  vertically in the free band between the bottom of the top status stack
  and the top of the bottom controls, with 12px clearance on each side.
  Scan area cycles height through 1/1, 2/3, 1/2, and 1/4 of the mode's
  guide width, capped by the free band's height. The guide collapses if
  no band remains. Barcode decodes the full frame at 1/1 and accepts code
  centers inside the visible camera view; smaller sizes decode only the
  guide and accept code centers inside it. Text always OCRs
  only the guide. Each mode persists its own size; defaults are Barcode 1/1
  and Text 1/4.
- Under 560px height, the Pattern control and mode switch sit side by side.
- Barcode mode shows the Type control where Text mode shows the Pattern
  control, so both modes give the guide the same band.

## Components

All interactive targets at least 48 x 48 CSS px (WCAG 2.2 SC 2.5.8 needs
24; 48 follows the larger Android guideline and clears Apple's 44pt).

- **Button, primary**: 56px tall, `radius-control`, `accent` fill and
  `accent-edge` edge, `on-accent` label `type-body` 600.
  States: hover (desktop) `accent-hover`; focus `focus-ring`;
  active `accent-active` and scale 0.98 (no scale under reduced motion);
  disabled 40% opacity, not focusable only when the action is truly
  unavailable; loading shows label text change (no spinner-only state).
- **Button, secondary**: 56px, transparent fill, 1.5px `border-control`,
  `text` label. Same state rules.
- **Button, tertiary (text)**: 48px tall, no border, `text` label 600,
  underline on hover. Destructive tertiary uses `error` color.
- **Camera control (bottom bar)**: 64 x 64 hit area, 24px line icon in a
  48px circle of rgba(0,0,0,0.55), `type-control-label` below in white.
  Torch is a toggle with `aria-pressed` and a fixed label and name,
  "Light"; the pressed state shows only as the circle filled `cam-accent`
  with an `on-cam-accent` icon. Hidden (not disabled) when unsupported; visible controls form
  one centered group for any count, `space-6` apart, narrowing to no less
  than `space-2` so all four (Light, History, Area, Zoom reset) fit a 320px
  screen. The label chip under the circle uses `radius-label`. Scan area appears in both modes; its
  label shows the current fraction and its accessible name starts with
  that label, then spells out the height ("Area 1/4, quarter height"). Changing size pauses detection for 1.5 seconds.
  Zoom reset appears only while a pinch has moved the zoom off its
  default: label is the relative level ("1.5x"), name "1.5x, reset
  zoom"; tapping it restores the default and hides it.
- **Zoom badge**: bottom center inside the viewfinder, `chrome-fill`
  pill, white semibold "1.5x". Shows on every zoom change, including
  reset, and fades out 1.2 seconds after the last one. Hidden from
  assistive tech; the zoom reset control carries the level.
- **Status pill**: over video, top center below the safe area, rgba(0,0,0,
  0.55) fill, white `type-small`, `radius-pill`. Non-interactive. It and
  the Text-mode pattern summary stack in one column, so enlarged text
  pushes the summary down instead of overlapping it. Under a Type lock the
  pill names it (`Point at a QR code`, `Point at a barcode. QR is off.`)
  and the 8-second hint names the lock instead of the generic hint.
- **Viewfinder**: four 28px L-shaped corners, 4px stroke, white. Lock
  state: corners turn `cam-lock` and contract 6px inward over `dur-fast`.
- **Detected outline**: polygon from the detector's corner points, 4px
  `cam-lock` stroke with 2px #16181A outer stroke, drawn on the frozen
  frame. Skip it if corner points are missing.
- **Value label**: `label-paper` block, `radius-label`, padding 16/16,
  `label-ink` mono value, `user-select: text`, wraps with
  `overflow-wrap: anywhere`, max height 40vh then scrolls inside.
- **Format tag**: pill, 1.5px `border-control`, `type-control-label`, text
  is the format name. Doubles as the sheet heading text.
- **Status line**: icon (16px) + `type-small` text. Copied: `success`
  check. Not copied: `text-muted` info icon. Failed: `error` icon.
- **Result sheet**: `surface`, `radius-sheet` top corners, `shadow-sheet`,
  bottom-anchored, content-height on tall screens, padding 16 + safe area.
  Contents top to bottom: format
  tag, value label, status line, action row (Copy | Scan again, equal
  widths, 12px gap; the two buttons stack when enlarged text needs it).
- **History row**: full-width button, min 64px tall, padding 12/16, format
  tag (Text uses `accent-tint`), value `type-row-value` clamped to 2 lines,
  meta line `type-small` `text-muted` ("Today 14:02"). States: hover `divider` fill;
  focus ring inset; copied state swaps meta for `success` "Copied" for
  `status-hold`.
- **Confirm bar**: replaces the history action row in place: `error-tint`
  background, question text, then Cancel (secondary) and Clear (`error-fill`).
- **Mode switch** (Barcode | Text): two native buttons in a 320px-capped
  segmented control above the camera bar, camera-chrome fill, each at
  least 48px tall. Selected: `cam-accent` fill, `on-cam-accent` label and edge,
  `aria-pressed="true"`.
- **Pattern control** (Text mode only): full-width 48px camera control
  above the mode switch, camera-chrome fill, white `type-body` 600 label
  "Pattern: {pattern}" clamped to 2 lines; the accessible name holds the
  full pattern. Replaced by "Try again" when the text scanner failed to
  load.
- **Type control** (Barcode mode only): the Pattern control component in
  the same slot above the mode switch. Label `Type: All`, `Type: Barcode`,
  or `Type: QR`; tap cycles All, Barcode, QR. Barcode and QR add a 2px
  inset `cam-accent` edge; the label carries the state. Name starts with
  the label and spells out the effect ("Type: QR, reads QR codes only").
  Each change saves (`code-type-v1`), announces, and pauses detection
  1.5 seconds. Barcode reads EAN-13, EAN-8, UPC-A, UPC-E, Code 128,
  Code 39, Code 93, ITF, Codabar; QR reads QR only; Data Matrix, PDF417,
  and Aztec only under All.
- **Number badge**: 32px circle, `cam-lock` fill, 2px #16181A edge,
  #16181A `type-body` 600 tabular number. Pressed (frame only): #16181A
  fill, `cam-lock` number.
- **Code chooser**: full-viewport modal dialog, transparent backdrop, no
  `frozen-dim`. Top: an `aria-hidden` marker layer with every candidate's
  detected outline and number badge, pointer targets at least 48 x 48
  (badge above box, smaller box above larger). Bottom: result-sheet look
  with heading "{n} codes found", muted "Choose the one to copy." 4px
  under it (as in the History header), History
  rows led by the number badge (format tag, value), and a full-width
  secondary Scan again. Focus starts on row 1. Escape equals Scan again.
  Backdrop taps do nothing. Landscape under 560px tall and at least 600px
  wide: end side sheet, min(360px, 45vw), fade only.
- **Pattern summary**: non-interactive camera chrome below the status
  pill, "Looking for {pattern}", hidden while the panel or result is open.
  Same padding as the status pill (8/16), so the stacked pills share edges.
- **OCR progress bar**: 6px determinate bar, shown only while the loader
  reports progress; `cam-accent` on camera chrome, `accent` on the panel.
  Each bar takes its name from the visible loading text beside it.
- **Pattern panel**: result-sheet style (`surface`, `radius-sheet`,
  `shadow-sheet`, 85dvh cap, internal scroll). Heading, load status,
  Recent rows with an `accent-tint` active state and Active tag, bordered
  Edit and Remove buttons, Code and Exactly digits option buttons,
  and an Advanced disclosure holding Custom pattern. Forms replace the list
  in place; fields have persistent labels, help text, and `error` text tied
  to the field. Remove confirms inside its row on `error-tint`, in a group
  named by its question "Remove {pattern}?"; every removal is announced.
  Code offers optional Starts with, Contains, and Ends with fields, then length
  and Letters, Numbers, and Symbols switches. Contains checks the raw text;
  one occurrence in the middle is exempt from the character switches.
  A live summary beneath the switches describes the current match rule; the
  fieldset refers to it and its static symbol help with `aria-describedby`.
  Letters and Numbers are allowed and required when enabled. Symbols are
  allowed when enabled; Symbols alone matches only non-empty symbol middles.
- **Text result**: format tag "Text", value label, then `type-small`
  `text-muted` "Pattern: {pattern}" above the status line. The outline is
  the matched word box padded 6px. Text-mode guide corners carry a soft
  dark drop shadow so they stay visible on white paper.
- **Reader dock**: `surface`, padding `space-3` plus the bottom safe
  area. Every dock button is 56px tall, in equal-column rows with
  `space-2` gaps (three or four across at 320px). Speech and copy status
  lines are `type-small` with `space-2` between them and the buttons. The
  Done confirmation stacks Save and close, Keep reading, and Discard full
  width on phones and puts them in one row when 12rem each fits. Reading
  column end actions (Add more, Retake) are 56px secondary buttons,
  `space-3` apart, `space-5` below the safety note, which is `type-small`.
- **Read failure tips**: the Advanced disclosure component (48px summary,
  drawn chevron), not the browser default marker.
- **Message screen** (start, errors, paused): `bg`, wordmark top-left
  (`type-body` 600, plain text), headline `type-title`, body `type-body`
  max 34ch, actions pinned to the bottom (primary above tertiary).

## Rules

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
- Programmatic focus stays in place; visible focus rings follow keyboard
  input and clear after pointer input.
- Text mode never scans without a valid active pattern. A custom regex
  that matches empty text or any single character is refused. Removing
  the active pattern pauses Text scanning. Progress shows a percentage
  only when the loader reports one. OCR files load from this site only.
- The chooser opens only for 2 or more distinct values inside the guide
  region; one code always follows the single-read flow.
- Nothing is copied or saved until the user picks. Copy runs inside the
  pick gesture.
- After a chooser pick or dismissal, every listed value is ignored for the
  rescan cooldown.

## Open items

- Text mode: accepted ranges (1 to 64 chosen), regex constructs, loader
  progress granularity (stage-based, not bytes), and device fit need
  engineering and user validation.

- History cap: proposed 50 entries, TBD by product owner.
- Platform permission-recovery wording (iPhone and Android settings
  paths) needs checking on current devices before release.
- Dark-mode white value label: verify glare is acceptable at night on a
  real device; fallback is `surface` + `text` in dark mode.
- App icon and favicon: TBD (graphic designer).
- Several codes in frame: chooser for 2+ distinct values
  (22-code-choice-design.md). Partial frame reads (only one of two codes
  decoded) need measuring on real labels.
