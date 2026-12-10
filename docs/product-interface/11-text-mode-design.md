# Text mode: interface design

Current pattern choice is Code, with optional Starts with, Contains, Ends with, Length, and Letters, Numbers, and Symbols switches. The older Starts with examples and interface string table below record the initial design; `src/strings.ts` defines current copy.

## 1. Design read

Designing: scanner and pattern setup for one-handed phone users extracting a printed code, vibe quiet and direct, on mobile web and iPad, design system locked `DESIGN.md`.

- R1 | Mode: targeted refinement, Operate. The camera remains the main screen; Barcode scanning, its copy flow, and existing controls retain their behavior. Confidence HIGH: `10-text-mode-brief.md`, `DESIGN.md`, and supplied screens.
- R2 | VARIANCE 2/10: keep the camera's centered guide and fixed bottom controls. Confidence HIGH: locked system.
- R3 | DENSITY 3/10: show the active pattern on camera; put setup and recent patterns in one panel. Confidence MED: fits the one-handed job, not user-tested.
- R4 | MOTION 2/10: state changes use existing 120ms and 200ms tokens. Confidence HIGH: locked system.
- R5 | Real material: barcoda, printed report IDs, part numbers, barcode results, camera image, viewfinder corners, yellow detection outline, white value label, local History, and existing light/dark screens. Confidence HIGH: supplied project artifacts.
- R6 | Absent material: user research, OCR performance measurements, real photographed text samples, and proof of pattern comprehension. Use the brief's values only as labeled examples. Confidence HIGH: none supplied.
- R7 | Idea: on this screen, the printed code inside a wide camera band becomes the same monospace value label already used for barcodes. Confidence HIGH: preserves the locked system.
- R8 | Competitor test: replacing barcoda with Google Lens breaks the idea's existing value label and History continuity; the device belongs to this app. Confidence MED: comparison is conceptual, not a feature audit.

## 2. Information architecture and flow

- F1 | Scanner answers: “Which mode and pattern are active, and where do I aim?” Its primary task is holding the printed line in the guide. Confidence HIGH: brief T1 to T4.
- F2 | Pattern panel answers: “What should count as a match?” It contains recent patterns, two common pattern forms, and an Advanced disclosure for regex. Confidence MED: shortest route for repeat use.
- F3 | Result answers: “What was found and copied?” History answers: “Which value can I copy again?” Both reuse the existing sheet and row. Confidence HIGH: fixed brief and `DESIGN.md`.
- F4 | Tap Text with a saved active pattern: retain that pattern and start lazy OCR loading; resume Text scanning when ready. Confidence HIGH: last-pattern decision.
- F5 | Tap Text without a saved pattern: open the pattern panel while OCR loads; choosing a valid pattern closes it and scans when ready. Confidence MED: avoids scanning without a criterion.
- F6 | Tap the camera's Pattern control: pause recognition, keep the stream, open the panel; Cancel returns to the previous active pattern. Confidence MED: follows existing History panel behavior.
- F7 | Tap a recent pattern: make it active immediately, move it to the top of the eight-item deduplicated list, close the panel, and scan when OCR is ready. Confidence HIGH: brief T4.
- F8 | Tap a form choice, enter its value, then tap Use pattern: validate, save, activate, close, and resume. Invalid input keeps the panel open with an inline error. Confidence HIGH: brief T5.
- F9 | Match on two consecutive reads: freeze, outline the chosen text box, beep, vibrate, attempt copy, save History, and show the result. Pick the match nearest the guide center when several qualify. Confidence HIGH: fixed brief.
- F10 | Scan again returns to Text with the same pattern. Switching to Barcode keeps the pattern for the next Text session and leaves Barcode behavior intact. Confidence HIGH: brief and persistence decision.
- F11 | Opening History pauses recognition. Closing it returns to the prior mode; a text row copies its value as existing rows do. Confidence HIGH: existing flow.
- F12 | Code combines optional case-sensitive start, contains, and end, total length, and Letters, Numbers, and Symbols switches. Contains matches raw trimmed text anywhere, including overlap with start or end. The switches check the non-empty middle; one contains occurrence in the middle is exempt. Enabled Letters and Numbers must occur in the checked middle; enabled Symbols are allowed but not required. Disabled kinds are excluded outside literals. All off allows any middle; Symbols alone allows only symbols outside literals. Symbols are non-whitespace characters outside ASCII letters and digits. Exactly digits matches a whole numeric token of the specified length. Confidence HIGH: current pattern definitions and tests.

## 3. Layout and hierarchy

- L1 | Camera order, top to bottom: non-interactive status pill; Text-only active-pattern summary; viewfinder; Text-only Pattern control; Barcode/Text switch; existing Light/History/Switch controls. Confidence MED: uses the bottom 40% for all actions.
- L2 | The mode switch is a two-button segmented control, centered at the 320px camera-control cap, directly above the existing bottom bar. Each half has at least a 48px hit area; selected state uses `accent` fill, `on-accent` text, and `aria-pressed`, with a dark edge where needed. Confidence MED: visible, thumb-reachable, and distinct from the camera switch.
- L3 | The existing three camera controls stay in their order and positions. Unsupported Light or Switch remains hidden under the existing rule; History remains centered. Confidence HIGH: locked system.
- L4 | Pattern is a full-width 48px camera control above the mode switch, labeled `Pattern: {pattern}` when active, with its own dark camera-chrome fill and white text. It is hidden in Barcode mode. Long custom patterns truncate visually, but its accessible name contains the full pattern. Confidence MED: direct access without crowding the mode switch.
- L5 | Text's active-pattern summary sits below the status pill as non-interactive `type-small` camera chrome: `Looking for {pattern}`. Hide it while the setup panel is open; keep Barcode's top area unchanged. Confidence MED: repeats the criterion near the aim area.
- L6 | Text guide: four existing 28px corners at 4px, width `min(90vw, 420px)`, height 112px, center at 42% of available camera height; crop OCR to this band. Barcode retains its 78vw, max-360px, 0.75-aspect guide and full-frame decode. Confidence MED: line-shaped guide reflects the actual crop.
- L7 | Pattern panel uses `surface`, `radius-sheet`, `shadow-sheet` over video. Top: heading `Choose a pattern`, an OCR loading progress line when needed, then recent rows if present; then Code and Exactly digits choices; Advanced custom regex last. Bottom: Cancel or Use pattern, with one primary action in each state. Confidence MED: common choices appear before syntax.
- L8 | Form view replaces the list within the same panel. Code has persistent Starts with, Contains, Ends with, and Length labels, plus Letters, Numbers, and Symbols switches. Contains uses the same input rules and help text as Starts with. A polite live summary below the switches describes the selected kinds; the fieldset references it and static symbol help. Exactly digits has `Number of digits`. Custom has `Regular expression`. Keep Cancel secondary and Use pattern primary in a bottom action row. Confidence MED: no nested sheet.
- L9 | Each recent row shows the human label plus separate Edit and Remove buttons. Tapping the label activates it; Edit opens its populated form; Remove asks for confirmation in the panel's action row before deletion. The active pattern cannot vanish silently: removing it returns to setup, with scanning paused, unless another valid pattern is selected. Confidence MED: guards accidental loss.
- L10 | Result sheet keeps existing order and action placement: `Text` format tag, value label, `Pattern: {pattern}` meta, copy status, Copy and Scan again. The text outline follows the selected OCR box when available; otherwise omit it as the barcode result does. Confidence HIGH: locked result pattern.
- L11 | Text History row keeps the existing value line and tap-to-copy behavior; meta reads `Text · {pattern} · {time}` and wraps below the value if needed. Barcode rows do not change. Confidence MED: preserves type, criterion, and time without truncating the criterion from accessibility text.

```text
Camera, Text                         Pattern panel, list
┌──────────────────────────────┐     ┌──────────────────────────────┐
│       ( Point at text )      │     │ Choose a pattern             │
│   Looking for Starts with QP │     │ Recent                       │
│                              │     │ Starts with QP  Edit Remove  │
│   ┌──────────────────────┐   │     │ 9 digits        Edit Remove  │
│   └──────────────────────┘   │     │ Starts with                  │
│                              │     │ Exactly digits              │
│  [ Pattern: Starts with QP ]  │     │ Advanced: Custom pattern    │
│  [  Barcode  |  Text      ]  │     │ [ Cancel ]                   │
│   Light   History   Switch   │     └──────────────────────────────┘
└──────────────────────────────┘
```

## 4. Type, color, spacing, and components

- C1 | Use `DESIGN.md` sans, mono, type scale, color roles, 4px spacing scale, radii, and one sheet shadow. No new font, color, icon language, or elevation. Confidence HIGH: locked system.
- C2 | Panel headings use `type-heading`; fields and primary controls use `type-body`; labels, hints, recents' meta, and the camera summary use `type-small`; values use existing mono tokens. Confidence HIGH: locked hierarchy.
- C3 | Panel and form use 16px side padding, 12px between related controls, 24px between groups, and the existing 420px wide-screen cap. Inputs use `surface` fill and 1.5px `border-control`; focus uses `focus-ring`. Confidence HIGH: existing tokens support this.
- C4 | The mode switch and recent rows support default, hover, visible keyboard focus, pressed/selected, disabled only when unavailable, loading, and error states. Selected mode changes fill, label state, and `aria-pressed`; loading never relies on a spinner alone. Confidence HIGH: locked component rules.
- C5 | Form fields retain labels above values. Invalid fields use `error` text plus error text tied to the field; Use pattern stays available for validation and does not close on error. Confidence MED: explicit correction path.
- C6 | Recent-row Remove is a 48px target with a text label; confirmation names the pattern and gives Cancel first, Remove second in `error`. No swipe-only action. Confidence MED: accessibility and data protection.

## 5. Interaction, motion, and states

- S1 | OCR loading, first use: show `Loading text scanner {percent}%` and a determinate progress bar from actual asset/worker progress in the camera or open pattern panel; if progress cannot be measured, show `Loading text scanner` without a fabricated number. Recognition waits; Barcode remains selectable after closing the panel. Confidence HIGH: brief T3 and honest progress rule.
- S2 | Ready: show `Point at text` and the active-pattern summary. Reading: show `Reading text` only during recognition, without flashing on every frame; retain the guide. Confidence MED: the status changes without drawing attention to every OCR cycle.
- S3 | Match found: corners lock to yellow over `dur-fast`; the frozen result shows the chosen box and existing copy status. Confidence HIGH: fixed brief and tokens.
- S4 | No match after `hint-delay` (8 seconds) of active reading: show `Hold the line inside the guide`; scanning continues. Reset the timer on mode/pattern change or result, not on every recognition cycle. Confidence MED: existing hint timing, new task-specific advice.
- S5 | Load failed: show `Text scanner didn't load` in the status area and a bottom `Try again` action; keep the Barcode switch and existing camera controls. Retry starts the OCR load again; no result or History entry is made. Confidence MED: recoverable Text-only error.
- S6 | Invalid pattern: inline message names the problem, retains the entered value, associates the error with the field, and moves focus to that field or its error on submit. Empty-matching and catch-all regex forms are rejected. Confidence HIGH: brief T5.
- S7 | Storage unavailable: show `Recent patterns aren't available on this device` in the panel; allow a session pattern and scanning/copying. Do not claim persistence. Confidence MED: aligns with existing History-off treatment.
- S8 | Sheet and panel enter/exit use `dur-base`; button feedback and guide lock use `dur-fast`. Reduced motion removes translation and scale, uses `dur-fast` fades, and changes the guide instantly. Confidence HIGH: locked motion tokens.

## 6. Responsive behavior and accessibility

- A1 | Portrait phone: stack Pattern, switch, and existing camera controls in the bottom thumb zone. At viewport height under 560px, place Pattern and the segmented switch side by side within the 320px cap, above the existing controls; shrink only the guide's height to fit, never the targets. Confidence MED: defined landscape accommodation needs device check.
- A2 | iPad landscape: keep the centered 420px pattern panel and 320px camera controls over full video; keep the Text band centered at 42%. Pattern panels cap at 85dvh and scroll internally, with actions above the safe-area inset. Confidence HIGH: locked wide and short-height rules.
- A3 | At 200% text zoom and on narrow phones, let the Pattern label wrap, turn recent rows into a value line plus Edit/Remove action line, and scroll the panel. No control or value is clipped by the bottom bar. Confidence MED: needs visual verification.
- A4 | Mode uses two native buttons with `aria-pressed`; both remain in the Tab order. Pattern panel is modal with a named heading, focus enters its first useful control, stays inside, and returns to Pattern or Text on close. Escape and browser Back close it without losing the current pattern. Confidence HIGH: [WAI-ARIA APG modal dialog pattern, accessed 2026-12-10](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).
- A5 | Use the existing polite, atomic status live region for loading milestones, ready, no-match hint, failure, pattern activation, and result. Do not announce every recognition cycle or duplicate an error that receives focus. Confidence HIGH: [WCAG 2.2 SC 4.1.3, accessed 2026-12-10](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html).
- A6 | Maintain 48 by 48px minimum targets, 4.5:1 text contrast, 3:1 required control contrast, a visible focus ring, and text/icon cues beyond color. Audit camera chrome over bright frames and any new selected-state edge. Confidence HIGH: locked system and [WCAG 2.2 target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum), [text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast), accessed 2026-12-10.
- A7 | Audit handoff: VoiceOver/iOS Safari and TalkBack/Android Chrome; keyboard-only and screen reader flow; iPhone/iPad portrait and landscape; light/dark; 200% zoom; forced colors; reduced motion; focus restore; progress announcements; long regex labels; safe-area and keyboard overlap. Confidence HIGH: brief T6 and existing audit scope.

## 7. Open questions and validation

- O1 | Open: What exact total-length range can Starts with accept? Recommend 1 to 64 characters, with the prefix shorter than the total; confirm with engineering and real print samples. Confidence LOW: no sample distribution supplied.
- O2 | Open: What numeric range can Exactly digits accept? Recommend 1 to 64 digits, with token boundaries so a nine-digit substring of a longer number does not match. Confidence MED: follows T2, range needs engineering review.
- O3 | Open: Which custom regex flags and constructs are supported? Recommend a case-sensitive pattern body without slash delimiters or user flags, then document any engine limits in the field help. Confidence LOW: matching engine policy is unspecified.
- O4 | Open: Can OCR report reliable progress across all lazy assets? Recommend a real percent when available and stage text otherwise; never fake completion. Confidence MED: implementation behavior unverified.
- O5 | Validate with real users: whether `Starts with` and `Exactly digits` are understood, whether the Pattern control is found with one hand, whether the 8-second hint helps, and whether a wide guide fits real report/part labels. Confidence LOW: no usability study performed.
- O6 | Validate on devices: T1's about-two-second match, T2's exact-length filtering, T3 failure/retry, T4 persistence, T5 regex rejection, and T6 layout/accessibility. Confidence HIGH: explicit acceptance scenarios, execution pending.

## 8. Proposed DESIGN.md addendum for implementer

- D1 | System: extend Operate camera to Text mode; printed line becomes the existing white mono value label. Keep the Barcode layout and all current navigation, URLs, copy voice, legal text, and event names. Confidence HIGH: targeted refinement.
- D2 | Tokens: reuse all existing colors, font families, type sizes, 4px spacing, radii, shadow, `dur-fast`, `dur-base`, and `hint-delay`; add no token values. Confidence HIGH: current tokens suffice.
- D3 | Layout: Text guide `min(90vw, 420px)` by 112px at 42% camera height; OCR crops to that guide. Add the Pattern and Barcode/Text controls above the current bottom bar; under 560px height, align them in one row. Confidence MED: requires device verification.
- D4 | Components: add two pressed-state mode buttons, a Pattern control, a modal pattern panel with recent rows and inline forms, and a determinate OCR progress bar when measurable. Apply existing focus, error, safe-area, and reduced-motion rules. Confidence HIGH: no new visual language.
- D5 | Rules: Text never scans without a valid active pattern; custom regex cannot match empty or everything; removal of the active pattern pauses scanning; no fake progress, remote OCR request, or silent copy claim. Confidence HIGH: brief and product constraints.
- D6 | Open items: accepted length ranges, regex flags/constructs, loader progress granularity, and device fit are TBD pending engineering and user validation. Confidence HIGH: no evidence yet.

## Interface strings

English, plain and direct. `{pattern}` is a human label such as `Starts with QP`, `9 digits`, or `Custom pattern`; `{value}` is the exact matched text. Existing Barcode, copy-status, and History strings remain unchanged. The dynamic pattern description must be available in full to assistive technology even when visually truncated.

| ID | Where / state | Text |
|---|---|---|
| MODE_BARCODE | Mode button | Barcode |
| MODE_TEXT | Mode button | Text |
| MODE_BARCODE_ARIA | Mode `aria-label` | Barcode mode |
| MODE_TEXT_ARIA | Mode `aria-label` | Text mode |
| PATTERN_CTRL | Camera control | Pattern: {pattern} |
| PATTERN_CTRL_EMPTY | Camera control, no active pattern | Choose a pattern |
| PATTERN_CTRL_ARIA | Camera control `aria-label` | Change text pattern. Current pattern: {pattern} |
| PATTERN_SUMMARY | Camera, non-interactive | Looking for {pattern} |
| TEXT_PILL_READY | Status pill | Point at text |
| TEXT_PILL_READING | Status pill | Reading text |
| TEXT_PILL_HINT | Status pill after 8s | Hold the line inside the guide |
| TEXT_LOAD | Loading, no measurable percent | Loading text scanner |
| TEXT_LOAD_PERCENT | Loading and progress value | Loading text scanner {percent}% |
| TEXT_LOAD_FAILED | Load failure | Text scanner didn't load |
| TEXT_RETRY | Failure action | Try again |
| PATTERN_TITLE | Panel heading | Choose a pattern |
| PATTERN_RECENT | List heading | Recent |
| PATTERN_RECENT_EMPTY | Empty list | No recent patterns |
| PATTERN_STORAGE_OFF | Panel notice | Recent patterns aren't available on this device. |
| PATTERN_STARTS | Choice | Starts with |
| PATTERN_DIGITS | Choice | Exactly digits |
| PATTERN_ADVANCED | Disclosure | Advanced |
| PATTERN_CUSTOM | Advanced choice | Custom pattern |
| PATTERN_LETTERS | Field label | Prefix |
| PATTERN_LETTERS_HELP | Field help | Matches the start of a word (case-sensitive). |
| PATTERN_TOTAL_LENGTH | Optional field label | Total length (optional) |
| PATTERN_TOTAL_LENGTH_HELP | Field help | Count letters and digits together. |
| PATTERN_DIGIT_COUNT | Field label | Number of digits |
| PATTERN_REGEX | Field label | Regular expression |
| PATTERN_REGEX_HELP | Field help | Enter a pattern without surrounding slashes. |
| PATTERN_USE | Primary form action | Use pattern |
| PATTERN_CANCEL | Panel action | Cancel |
| PATTERN_EDIT | Recent row action | Edit |
| PATTERN_EDIT_ARIA | Recent row `aria-label` | Edit {pattern} |
| PATTERN_REMOVE | Recent row action | Remove |
| PATTERN_REMOVE_ARIA | Recent row `aria-label` | Remove {pattern} |
| PATTERN_RECENT_ARIA | Recent row selection `aria-label` | Use {pattern} |
| PATTERN_REMOVE_CONFIRM | Confirmation | Remove {pattern} from recent patterns? |
| PATTERN_REMOVE_CANCEL | Confirmation action | Cancel |
| PATTERN_REMOVE_OK | Confirmation action | Remove |
| PATTERN_ERROR_LETTERS | Inline error | Enter a prefix using letters or digits. |
| PATTERN_ERROR_DIGITS | Inline error | Enter a number of digits. |
| PATTERN_ERROR_LENGTH | Inline error | Total length must be longer than the prefix. |
| PATTERN_ERROR_RANGE | Inline error | Enter a length from {min} to {max}. |
| PATTERN_ERROR_REGEX_EMPTY | Inline error | Enter a regular expression. |
| PATTERN_ERROR_REGEX_INVALID | Inline error | This regular expression isn't valid. Check the symbols. |
| PATTERN_ERROR_REGEX_BROAD | Inline error | This pattern matches empty or almost any text. Make it more specific. |
| RESULT_TEXT_TAG | Result format tag / History type | Text |
| RESULT_TEXT_PATTERN | Result meta | Pattern: {pattern} |
| HISTORY_TEXT_META | Text row meta | Text · {pattern} · {time} |
| LIVE_TEXT_LOADING | Live region, first load | Loading text scanner. |
| LIVE_TEXT_PROGRESS | Live region, meaningful progress milestone only | Text scanner {percent}% loaded. |
| LIVE_TEXT_READY | Live region | Text scanner ready. Looking for {pattern}. |
| LIVE_TEXT_HINT | Live region, once per scan attempt | No match yet. Hold the line inside the guide. |
| LIVE_TEXT_FAILED | Live region | Text scanner didn't load. Try again or use Barcode mode. |
| LIVE_PATTERN_ACTIVE | Live region, pattern selected | Looking for {pattern}. |
| LIVE_PATTERN_REMOVED | Live region, removal confirmed | {pattern} removed. Choose a pattern to scan text. |
| LIVE_TEXT_MATCH_COPIED | Live region, confirmed copy | Text scanned: {value}. Copied to clipboard. Pattern: {pattern}. |
| LIVE_TEXT_MATCH_NOT_COPIED | Live region, copy not confirmed | Text scanned: {value}. Not copied. Use the Copy button. Pattern: {pattern}. |
| LIVE_TEXT_MATCH_LONG | Live region, value over 200 characters | Text scanned, {length} characters. {copyStatus} Pattern: {pattern}. |

Unverified: no live device, accessibility audit, OCR timing, progress API, or usability test was run; all device-fit and comprehension judgments remain recommendations.
