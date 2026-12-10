# Code choice accessibility audit, 2026-12-10

## Target and scope

WCAG 2.2 AA, web. Scope: Barcode-mode Type control and multi-code chooser on iPhone Safari first, iPad, and Android Chrome. Keyboard and VoiceOver/TalkBack are relevant. No legal conformance claim was requested. Git belongs to the lead; this audit made no branch or commit. The working tree already contained the feature, docs, scripts, tests, and screenshots described in `20-session.md`; those changes remain in place.

## Findings

ID | SEVERITY | location | SC failed | problem | fix | confidence
---|---|---|---|---|---|---
A1 | HIGH | `src/main.ts:765` before fix; `src/strings.ts:84` before fix | 2.5.3 Label in Name | For values over `LONG_VALUE`, the row's accessible name gave only a character count and omitted the visible value, so voice users could not name the visible choice and screen-reader users could not distinguish long codes by value. | Name every row with its number, format, and complete value. | HIGH: conditional name construction in code; the Chromium tree confirmed the short-value branch, while the long-value branch was verified by code review only.
A2 | MEDIUM | `src/main.ts:913` before fix; chooser in Chromium | 2.4.7 Focus Visible | Tab after Scan again moved focus to `BODY`, then `DIALOG`, with no visible focused control. | Wrap Tab at Scan again to row 1 and Shift+Tab at row 1 to Scan again. | HIGH: observed `document.activeElement` during keyboard navigation in Chromium before and after the fix.

## Roadmap and fixes

A1 | Use the existing full-value name for all chooser rows | S | Long names can be verbose; the full code is needed to distinguish choices.

A2 | Keep keyboard focus on chooser controls at both Tab boundaries | S | Native dialog focus behavior varies by browser; check on target devices.

A1: `src/main.ts`, `src/strings.ts`. Removed the length-only name. The row still receives focus first; selecting it still opens the result dialog and follows that dialog's focus rule. No commit, per `20-session.md`.

A2: `src/main.ts`. Tab now wraps from Scan again to row 1; Shift+Tab wraps from row 1 to Scan again. Escape still closes the chooser and focuses Type. No commit, per `20-session.md`.

## Verification

- Automated scan: baseline not run; final not run. axe-core is not installed, and no scanner was added. Automated coverage would be partial even if available.
- Build: `rtk npm run build` passed after both fixes. Tests: `rtk npm test`, 51 passed, 0 failed. `rtk git diff --check` passed.
- Browser: Playwright Chromium headless with `vite preview`, fake camera QR plus EAN-13 clip. Both light and dark themes exposed a named dialog, heading, description, two list items, row names with number/format/value, and Scan again in `ariaSnapshot`. Type exposed a button named `Type: All, reads every code`.
- Keyboard: focus opened on row 1; Tab reached row 2 and Scan again. Before A2, next Tab reached `BODY`, then `DIALOG`. After A2, Tab returned to row 1 and Shift+Tab returned to Scan again. Escape closed the dialog and focused Type. The modal was not left open; the browser and preview server were closed.
- Contrast: calculated from computed CSS colors using WCAG relative luminance. Badge number `#0b1020` on `#a5b4fc`: 9.50:1. Row text: 17.85:1 light, 13.35:1 dark. Helper text: 7.58:1 light, 5.71:1 dark. Type white text against the brightest possible camera chrome fill: 4.74:1. The locked edge can reach only 1.59:1 against a bright frame, but the persistent `Type: Barcode` or `Type: QR` text conveys the state; the edge is supplementary. No palette decision is needed.
- Reflow: Chromium at 320 x 640 CSS pixels with a CSSOM 200% text override showed no horizontal document overflow. The chooser sheet stayed within the viewport, its list scrolled vertically, and Scan again stayed visible. This was a text-size simulation, not browser page zoom.
- Code review: native buttons and `<dialog>`, `showModal()`, initial and return focus, non-focusable `aria-hidden` marker layer, Type label/state, reduced-motion rules, target dimensions, and chooser list overflow. Existing screenshots showed the visual order for the light-theme chooser. No real assistive technology was run.

## Sources

Checked 2026-12-10, WCAG 2.2 scope: [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [2.5.3 Label in Name](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name), [2.4.7 Focus Visible](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible), [1.4.3 Contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum), [1.4.10 Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow), [1.4.11 Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast), [2.5.8 Target Size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum), and [WAI-ARIA APG Modal Dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).

## Residual risk, design, and docs

- VoiceOver on iPhone/iPad, TalkBack on Android, voice control, switch access, touch exploration, real Safari/Chrome camera behavior, and native page zoom were not tested because those devices and AT were unavailable. Dialog announcements and focus wrapping on those platforms remain unverified.
- The full-value name for a code over `LONG_VALUE` was checked in code, not with a long-code camera fixture or real screen reader. Screen-reader speech and navigation through a long name remain unverified.
- No design decision is required for these fixes. The locked edge is a secondary cue because the visible Type text states the lock.
- No README, DESIGN, or changelog text became wrong from these accessibility fixes. This report is the only documentation added; no changelog was created.

Unverified: target-device AT and touch behavior; long-code runtime announcement; native 200% page zoom; full WCAG 2.2 AA conformance outside this scoped audit.
