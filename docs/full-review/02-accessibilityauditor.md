# Accessibility audit: scancopy (full review)

## 1. Conformance target and scope

Target: WCAG 2.2 Level AA. No legal driver was stated. Platforms: mobile web, with iPhone and iPad Safari (iOS 17+) and Android Chrome as the primary targets. Assistive technology in the audience: VoiceOver, TalkBack, Voice Control, Switch Control, and keyboards on iPad.

In scope: the camera screen (mode switch, Scan area, Light, History, Pattern control, status pill), the result sheet, the History panel (format tags, Clear all inline confirm), and the Pattern panel (Active row, Edit and Remove, inline remove confirm, option buttons, forms, Advanced disclosure). Both themes. iPhone (390x844) and iPad (1180x820) sizes.

Baseline: commit `1d6cf26`. All file:line references point to that commit. Another reviewer edited `src/main.ts`, `src/strings.ts`, and `src/patterns.ts` during this audit, so the working-tree line numbers may differ. The dynamic checks ran against a copy of `dist/` built at 12:17, after the 12:16 commit, so they reflect `1d6cf26` and none of the parallel edits.

Status of the prior audit (`docs/product-interface/04-accessibilityauditor.md`): A01 is fixed, because each modal now has its own live region (`index.html:134,152,181`, `src/main.ts:198-214`). A02 is fixed by the read-only textarea plus select on copy failure (`index.html:139`, `src/main.ts:224-229,696`). A03 is fixed by the history fallback field (`src/main.ts:815-827`). A04 is fixed, because the Light name now follows its label (`src/main.ts:385-388`), but see A07. A05 is fixed, because camera entry focuses History and headings show a ring under keyboard input (`src/main.ts:376`, `src/styles.css:115-122`).

## 2. Findings

Counts: CRITICAL 0, HIGH 0, MEDIUM 4, LOW 5. A finding marked SUSPECTED needs assistive-technology confirmation.

| ID | Severity | Location | SC | Problem | Fix |
|---|---|---|---|---|---|
| A01 | MEDIUM | `src/strings.ts:51-52`, `src/main.ts:925-926`, `src/main.ts:741`, `DESIGN.md:166-168` | 2.5.3 | The visible label is "Area 1/4", but the accessible name is "Scan area, quarter height", which does not contain "Area 1/4". A Voice Control user who says "Tap Area 1/4" gets no match. axe `label-content-name-mismatch` (serious) flags `#ctrl-area` in all 4 device/theme runs. Confidence HIGH. | Make the name start with the visible label: `CTRL_AREA_ARIA: (size, name) => \`Area ${size}, ${name}\`` ("Area 1/4, quarter height"). Pass `area` and `AREA_NAMES[area]` at both call sites. Update the DESIGN.md sentence to say the name starts with the label. |
| A02 | MEDIUM | `src/styles.css:418-432` (pill at `top: safe-top`), `src/styles.css:896-907` (`.text-status` at fixed `top: safe-top + 44px`), `index.html:94-98` | 1.4.4 | In Text mode at 200% text size, the status pill ("Point at text") covers the top 12px of the "Looking for ..." summary pill. This was measured at 390x844, 320x568, and on iPad at 1180x820. The fixed 44px offset does not grow with text. At 390 and 200% the Pattern control also clamps to 2 lines ("Pattern: Starts with QP (12..."); the summary pill repeats that text, so the clamp itself loses no content. Confidence MED: the test raised the root font size to 200% in Chromium, which approximates Android Chrome text scaling and is not Safari. | Stack both pills in one flow container: wrap `#pill` and `#text-status` in `<div class="camera-top">` with `position:absolute; top:var(--safe-top); left:50%; transform:translateX(-50%); display:flex; flex-direction:column; align-items:center; gap:var(--space-2); max-width:calc(100% - 2*var(--space-4))`. Remove the absolute positioning and fixed `top` from `.pill` and `.text-status`. |
| A03 | MEDIUM | `src/styles.css:829-845` (`.panel-actions`), `src/styles.css:678-682` (`.action-row` 1fr 1fr) | 1.4.4, 1.4.10 | At 200% text, "Back to scanning" runs past the right edge of the viewport and is clipped: at 390x844 it reads as "Back scann" (measured), and the same happens at 320x568. At 320x568 and 200%, "Clear" in the clear confirm and "Use pattern" in the pattern form also cross the viewport edge. The cause: `Clear all` is `flex:none` and the two-column grid cannot shrink below the longest word. No overflow occurs at 320x568 at 100% or at 844x390. Confidence MED (same method as A02). | `.panel-actions { flex-wrap: wrap }` and `.panel-actions > .btn-primary { flex: 1 1 12rem }`. Change `.action-row` to `grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr))` so the buttons stack when the text is large. Keep DOM order for focus. |
| A04 | MEDIUM | `src/main.ts:406-412` and `:727` (Light failure), `src/main.ts:500-508` (barcode hint), `src/main.ts:429` ("Get ready") | 4.1.3 | Several visible status messages in the pill never reach a live region. "Light not available" appears after a failed Light toggle, and the 8-second barcode hint ("Hold steady, a hand's width away" / "Try the light if it's dark" / "Line up one code in the frame") appears in Barcode mode. Text mode announces its hint (`:504`); Barcode mode does not. A screen reader user who presses Light hears nothing when it fails. Confidence HIGH for the code path; actual speech untested. | In `flashPill`, also call `announce(text)`. In the hint timer's barcode branch, call `announce()` with the same string. Leave "Get ready" silent: it lasts 1.5 s and fires after every scan, so announcing it would add noise. |
| A05 | LOW | `src/main.ts:1231-1271`, `src/strings.ts:158` | 4.1.3 (best practice), 3.3.4 (advisory) | The inline remove confirm hides the pattern name, so the row reads only "Remove this pattern?" with bare "Cancel" and "Remove" buttons. Nothing ties the question to the buttons programmatically. After removing a pattern that is not active, nothing confirms the removal, and `#patterns-live` keeps the stale "Remove this pattern?" (observed in Chromium). Focus moves to the first row. | Change the question to name the pattern, for example `PATTERN_REMOVE_CONFIRM: (p) => \`Remove ${p}?\``. Give `confirm` `role="group"` plus `aria-labelledby` pointing to the question's id. Announce on every removal, for example "`${p}` removed.", and keep the longer message when the active pattern was removed. Both strings need designer sign-off. |
| A06 | LOW | `src/main.ts:1208-1216` (Active row), `src/strings.ts:124`, `src/main.ts:954` (Pattern control) | 2.5.3 (best practice) | On the active row, the visible text is "Starts with QP Active" and the name is "Use Starts with QP". The "Active" tag is `aria-hidden`, and axe flags `label-content-name-mismatch` in every Pattern panel state. Speech input still matches "Starts with QP". The Pattern control's name, "Change text pattern. Current pattern: X", contains the visible "Pattern: X" but does not start with it. | Active row: `aria-label` "Use ${p}, active" (keep `aria-current`). Pattern control: name "Pattern: ${p}. Change pattern", so the name starts with the visible label. |
| A07 | LOW | `src/main.ts:384-388`, `src/strings.ts:48-49`, `DESIGN.md:163-165` | 4.1.2 (APG toggle pattern) | Light changes both its name ("Light" to "Light on") and `aria-pressed`, so VoiceOver can say "Light on, toggle button, selected". The APG button pattern says a toggle's label should not change with its state (unverified recollection). The current naming came from fixing the old A04 finding against 2.5.3. Needs a design decision. | Preferred: keep the visible label "Light" and signal the on state with the yellow fill and `aria-pressed`. Alternative: keep the changing label and drop `aria-pressed`. Do not keep both. |
| A08 | LOW | `index.html:66`, `src/main.ts:775`, `src/strings.ts:59,83` | Best practice (axe `region`) | `#row-hint`, the description for History rows, sits outside every landmark and outside the History dialog; axe flags `region` on start and camera. Its text, "Tap to copy", tells keyboard and switch users to tap. `CTRL_HISTORY_ARIA(1)` produces "History, 1 scans". | Move `#row-hint` inside `#history`. Reword it to "Copies the value". Use the singular form when the count is 1. |
| A09 SUSPECTED | LOW | `index.html:97`, `index.html:185` | 4.1.2 | The two `<progress>` bars have no accessible name. Nearby text states the percentage, so no information is lost, but a screen reader announces an unnamed "progress bar". They were not visible in the scanned states, so axe could not test them. | Patterns panel: `aria-labelledby="patterns-load-text"`. Camera: `aria-labelledby="pill"`, or set an `aria-label` from `strings.ts` in `fillStaticText`. |

These checks passed (meets AA on these views, by tool, code, and tree inspection; AT untested). Result sheet: a dialog named "Scanned EAN-13"; focus goes to Scan again after a copy and to Copy otherwise; the dialog's own status region announces the value; the value textarea is labelled. History: each row is a native button named with the format tag, value, and time; the confirm moves focus to Cancel and announces the question; after Clear, focus moves to Back to scanning. Pattern form: persistent labels; help text and errors are linked by `aria-describedby`; a failed submit sets `aria-invalid` and focuses the invalid field; submit stays enabled. Advanced is a native `<details>`. Mode switch: native buttons with `aria-pressed`, and the names "Barcode mode" and "Text mode" start with the visible labels. Every interactive target measured at least 48x48 CSS px (Edit 59x48, Remove 94x48, camera controls 69x68 and 77x68, mode buttons 154x48). Focus not obscured: the confirm bars sit in the layout flow, not on top of the list. Contrast: every text token pair passes; see section 4.

## 3. Fixes applied

None. This was a read-only audit. Git and `src/` belong to other agents.

Fix plan, in order:

| ID | Approach | Effort | Risk |
|---|---|---|---|
| A01 | Change the string and its two call sites; update one DESIGN.md sentence | S | None visual. Focus stays on the button. |
| A04 | Add `announce` calls in `flashPill` and the barcode hint branch | S | Speech chatter. Keep "Get ready" silent. |
| A03 | Wrap the action bar and auto-fit the action row grid | S | Buttons stack at large text sizes; at default size the layout is unchanged at 390 wide. Check the iPhone screens. |
| A02 | Put the pill and pattern summary in one flex column | S-M | Visual position of the pills; rerun the screens script. |
| A05 | Pattern-named question, group label, announce every removal | S | New strings need sign-off. |
| A06 | Two aria-label strings | S | None. |
| A08 | Move the hint into the dialog, reword it, fix the plural | S | None. |
| A09 | Add `aria-labelledby` to both progress bars | S | None. |
| A07 | Design decision first | S | Changes the documented Light behaviour. |

## 4. Verification evidence

Automated scan: axe-core 4.14.1 (tags wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa, best-practice) injected with Playwright 1.62.1 into Chromium headless, with a fake camera. It scanned 9 states (start, result, Text camera, Pattern list, remove confirm, form with error, Advanced open, History, Clear confirm) in iPhone and iPad sizes, light and dark: 36 scans. Violations in every device/theme run: `label-content-name-mismatch` (serious) on `#ctrl-area` (camera), and on the active "Use" row (Pattern list, remove confirm, Advanced); `region` (moderate) on `#row-hint` (start, camera). There were no other violations. axe reported `color-contrast` as incomplete for 6 nodes on the camera view, because the text sits over video. No final scan was run because no fix was applied.

Accessibility tree (Playwright `ariaSnapshot`, Chromium): names, roles, and states as listed under the passed checks. Observed in this tree: the remove-confirm row exposes only "Remove this pattern?", "Cancel", and "Remove", and `#patterns-live` still holds "Remove this pattern?" after a non-active pattern is removed. `aria-current` on the active row did not appear in the snapshot. Playwright's snapshot format may omit that state, so its exposure is unverified.

Keyboard (Chromium, Tab key). Camera focus order: Pattern, Barcode, Text, History, Area, which matches the visual top-to-bottom order. On entering the camera, focus lands on History. The focus ring on camera controls is 3px white plus a 5px black shadow (computed style checked). Result: the textarea, then Copy, then Scan again. Escape on the result sheet, History, and the Pattern panel goes through the `cancel` handlers (code review).

Contrast (WCAG luminance formula on tokens from `src/styles.css:5-69`). Text on surfaces: muted 6.26 (light, surface) / 5.78 (light, bg) / 6.43 (dark, surface) / 4.91 (dark, on accent-tint). Error 5.59 (light, on error-tint) / 6.40 (dark, on error-tint). Success 4.98 (light, on bg). White on danger fill 6.54. Inputs: border 3.26 (light) and 3.31 (dark). Camera: white text on the 55% black chrome over pure white is 4.74. All pass. Below 3:1, but not required for text buttons (Understanding 1.4.11): the secondary button border on error-tint (2.79 light, 2.92 dark), the dark danger-fill edge on surface (2.53), and the dark border on accent-tint (2.53). Each of these buttons has a text label that passes, so none is a failure.

Text size and reflow: the root font size was raised to 200% in Chromium at 390x844, 320x568, and 1180x820; 320x568 at 100% and 844x390 were also checked for horizontal overflow and pill overlap. Results are in A02 and A03. At 100%, 320x568 and 844x390 showed no overflow. Screenshots were reviewed in `docs/product-interface/screens/` (Pattern list light, remove confirm dark, Text scanning light, Clear confirm light) and probe captures were saved in the scratchpad.

Manual AT: none. No VoiceOver, TalkBack, Voice Control, Switch Control, or iPad Full Keyboard Access was available.

Automated coverage is partial. A clean axe result covers only the rules axe can test.

## 5. Not tested and residual risk

- VoiceOver and TalkBack speech: live-region timing when focus moves at the same moment (Clear all, remove confirm, result open) is unknown; a dropped announcement would leave the user without the confirm question.
- Voice Control: the A01 mismatch is inferred from the names. Whether Voice Control matches "Area 1/4" and "Area one quarter" was not tested.
- iPad Full Keyboard Access: the focus ring depends on a `keydown` adding `.keyboard-input` (`src/main.ts:1420-1421`). If Safari with Full Keyboard Access fires no `keydown` for its focus moves, the ring never shows (2.4.7 risk).
- Safari text size (aA menu, Dynamic Type): A02 and A03 were measured only with a Chromium root font size override.
- Forced colors: the rules exist (`src/styles.css:875-884,1240-1249`) but were not rendered. In forced colors the Active row and the confirm rows lose their tint, but their text still shows the state.
- Real camera imagery: chrome contrast was calculated for the worst case, not sampled from live frames.
- Reduced motion: the rules were reviewed (`src/styles.css:578-598,1250-1255`) but not rendered.

## 6. Design decisions and unverified items

Design decisions: A07 (Light toggle naming); A05 and A08 wording ("Remove {pattern}?", "{pattern} removed.", the row hint text); A02 and A03 layout at large text sizes (stacked pills, stacked action buttons); the DESIGN.md Area naming sentence for A01.

Unverified:

- A09 (SUSPECTED).
- Exposure of `aria-current` on the active row.
- All screen reader, Voice Control, Switch Control, and Full Keyboard Access behaviour.
- Safari rendering at large text.
- Forced-colors and reduced-motion rendering.
- Live camera contrast.
- A04 announcement wording as heard by real AT.
- SC text and the APG toggle guidance were not re-fetched this session. SC numbers follow WCAG 2.2 (https://www.w3.org/TR/WCAG22/, last checked 2026-12-09 per the prior audit). The A07 APG guidance is unverified recollection: https://www.w3.org/WAI/ARIA/apg/patterns/button/.

## 7. Docs and changelog

Only this file was written. No app code, docs, or changelog changed.
