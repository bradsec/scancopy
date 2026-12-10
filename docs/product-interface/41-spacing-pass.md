# Spacing and rhythm pass (2026-12-10)

Trigger: on iPhone Safari, "some of the webui buttons and text spacing is
a bit messy crowded and uneven." Scope: a craft pass on spacing, rhythm,
alignment and target size across every surface. No palette, type family,
IA, label, string or behaviour changes. Git is owned by the lead: nothing
was committed; files are listed per finding.

## 1. Design read

Reading this as: a camera-first Operate tool for people copying codes and
reading labels one-handed on a phone, plain and quiet, leaning dark camera
chrome with slate sheets and one yellow accent (DESIGN.md, locked).

## 2. Findings

Evidence: renders from scripts/screens.mjs at HEAD a1b3bc6 (iPhone 390x844,
iPhone 320x640, iPad, landscape, light and dark) and a Playwright
measurement script against the built app. Surface mode: all Operate, the
reader is Read.

| ID | Severity | Location | Problem | Fix |
|---|---|---|---|---|
| S1 | CRITICAL | src/styles.css `.camera-bar` (was line 517) | With Light, History, Area and Zoom reset all visible, 4 x 64px controls plus 3 x 32px gaps need 352px. Measured at 320px: controls span x = -19 to 339, so Light and Zoom reset are clipped off screen (camera uses `overflow: clip`). Same overflow at 375px (343px content). | Gap is `clamp(space-2, (100% - 4 x 64px) / 3, space-6)`: 32px wherever it fits, narrowing at small widths. Measured after: x = 13 to 307 at 320px, unchanged at 390px. |
| S2 | HIGH | src/styles.css reader dock (was lines 1132-1146) | Dock rows were different heights (Smaller/Read aloud/Larger 56px, Copy/Save/Done 64px), padded 8px with the last row 8px off the screen edge, and the copy status ("Saved to History") sat 4px under the buttons at 14px, off the type scale. Reads as cramped and uneven. | Both rows 56px, dock padding `space-3` plus safe area, status lines `type-small` 15/20 with `space-2` margins. |
| S3 | HIGH | src/styles.css `.reader-confirm .reader-actions` (was line 1122) | Done confirmation laid three buttons out 2 + 1 at phone widths: Save and close and Keep reading each wrapped to two lines, Discard sat alone at half width. | `minmax(min(100%, 12rem), 1fr)`: one full-width column on phones, one row of three when wide. |
| S4 | MEDIUM | index.html read failure `<details>` | "Tips for small print" used the browser default disclosure: about 24px tall (below 44px) with a default triangle marker, unlike the pattern panel's Advanced disclosure. | Add class `advanced` (existing component: 48px summary, drawn chevron); `.advanced > p` gets `space-1` above. |
| S5 | MEDIUM | src/styles.css `.active-tag` | In the pattern panel the Active tag inherited `align-self: flex-start` from `.format-tag`, so it sat above the centre line of its pattern label. | `align-self: center` on `.active-tag`. |
| S6 | LOW | src/styles.css `.reader-end-actions` | Add more and Retake were 48px with an 8px gap, unlike every other secondary button (56px, 12px gap). | 56px default, `space-3` gap, `space-5` above. |
| S7 | LOW | src/styles.css `.reader-safety`, `#read-speech-status`, `#read-copy-status`, `.read-shutter`, `.reader-header h1` | Off-scale type: 14px (.875rem) status and safety text, 18px shutter label with no line height, reader title line height 30px. | `type-small` 15/20, `type-body` 17/24, `type-heading` line height 26px. |
| S8 | LOW | src/styles.css `.pattern-summary` | The stacked Text-mode pills used different insets (status pill 8/16, summary 4/12), so their edges and heights did not match. | Summary padding 8/16. |
| S9 | LOW | src/styles.css chooser sheet | "Choose the one to copy." sat 12px under "2 codes found"; the History header pairs heading and count 4px apart. | `.chooser-sheet > .sheet-heading + .small` margin-top resolves to 4px. |
| S10 | LOW | src/styles.css `.cam-ctrl-label` | Literal 4px radius, off the radius scale. | `radius-label`. |

Checked and not findings: start and error message screens (one column,
12px rhythm, actions pinned); result sheet (16px padding, 12px gaps; Copy
and Scan again stack at 320px by the existing auto-fit rule); History rows,
empty state and clear confirmation; mode switch and Type/Pattern controls
(48px, 8px stack gap, 16px edges aligned with the bar). No interactive
target under 44px was measured on the start or camera screens at 320px or
390px.

## 3. Fixes applied

Not committed (git owned by the lead). Files per finding:

- S1, S2, S3, S5, S6, S7, S8, S9, S10: src/styles.css
- S4: index.html, src/styles.css
- Docs: DESIGN.md (S1, S2, S3, S4, S6, S8, S9, S10)
- Screens: scripts/screens.mjs adds 320px captures of the result sheet,
  Text scanning, pattern panel, Read camera, reader and reader while
  speaking (`tablet-iphone-320-*`).

## 4. Design system decisions recorded (DESIGN.md)

- Camera control group: `space-6` apart, narrowing to no less than
  `space-2` so four controls fit 320px; label chip uses `radius-label`.
- Pattern summary: same 8/16 padding as the status pill.
- Reader dock: new component entry (56px buttons, `space-2` grid gaps,
  `space-3` padding, `type-small` status lines, stacked Done confirmation
  on phones, 56px end actions `space-3` apart).
- Read failure tips: the Advanced disclosure component.
- Code chooser: subtitle 4px under the heading.

## 5. Verification

- `rtk npm test`: pass 118, fail 0.
- `rtk npm run build`: built (type-check included).
- Screens command (once, after the edits): "Screens: passed, including Read capture, Add more, Done confirmation, saved reads and mixed History, dark hint, cancel, blank failure, and Barcode/Text checks". It includes the reader dock label-overflow check at 320, 375 and 390px in every speech state.
- Measurement (Playwright, built app, 320x640 and 390x844): four camera
  controls at 320px span x = 13 to 307 after (x = -19 to 339 before);
  no visible target under 44px on start or camera screens.
- Contrast: no colour pair changed; text moved to larger sizes only.
- Before and after images: /tmp/claude-1000/s/203469869967/scratchpad/spacing/
  (before left, after right).

Unverified:
- Real iPhone Safari rendering (SF Pro metrics differ from headless
  Chromium's fallback font; "Read aloud" wraps in Chromium at 390px and
  may not on iPhone).
- Largest Dynamic Type sizes on device; the reader dock height at 200%
  text was not measured.
- Read processing sheet: no capture exists in the screens command; its
  layout was checked from source only (SUSPECTED clean).
- Landscape reader dock (one-row layout in 32-read-design.md) is not
  implemented; not in scope of this pass.

## 6. Deferred

- Read camera stack mixes a 64px shutter with a 48px Back to text control:
  deliberate per 32-read-design.md (shutter is the capture action); left.
- Reader dock shows two yellow primaries (Read aloud and Done): an
  emphasis question, not spacing; propose to the lead.

## 7. Docs and changelog

DESIGN.md updated as listed in section 4. No CHANGELOG exists; none created.
