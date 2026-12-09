# Accessibility audit: barcoda build

## 1. Target and scope

Target: WCAG 2.2 Level AA for the mobile web app, with iPhone Safari on iOS 17+ and Android Chrome primary. No legal conformance claim was requested. Scope: start, camera, result, copy failure, history, clear confirmation, pause, and camera error views. This is a code and screenshot audit of the built app, not a conformance certification.

Evidence: `docs/product-interface/00-brief.md`, `DESIGN.md`, `index.html`, `src/main.ts`, `src/strings.ts`, `src/styles.css`, built `dist/`, and 11 supplied iPhone screenshots across light and dark themes. W3C [WCAG 2.2 Recommendation](https://www.w3.org/TR/WCAG22/) and [modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) checked 2026-12-09. The dialog pattern says content outside a modal is inert. [Status Messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html), [Label in Name](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html), and [Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) checked 2026-12-09, scope WCAG 2.2.

## 2. Findings

Count: CRITICAL 0, HIGH 3, MEDIUM 2, LOW 0. `SUSPECTED` means the failure needs browser or assistive technology confirmation.

| ID | Severity | Location | SC failed | Problem | Fix |
|---|---|---|---|---|---|
| A01 SUSPECTED | HIGH | `index.html:48`, `src/main.ts:414-421`, `src/main.ts:443`, `src/main.ts:499`, `src/main.ts:552` | 4.1.3 | The sole live region sits outside both `showModal()` dialogs. Modal inertness can suppress scan-result, copy-result, history-copy, and clear announcements. Confidence MED: structure is certain; actual AT output untested. | Put a persistent status region inside each modal and route announcements to the active region. |
| A02 SUSPECTED | HIGH | `index.html:105`, `src/main.ts:443`, `src/strings.ts:57` | 2.1.1 | If clipboard write fails, the fallback says to select text in a nonfocusable paragraph. Keyboard and switch users have no reliable way to select exactly the value. Confidence MED: markup and failure path reviewed; keyboard browser behavior untested. | Use a read-only, focusable text control for the full value and move focus to it on failure. |
| A03 SUSPECTED | HIGH | `src/main.ts:509-522`, `src/main.ts:547-552`, `src/styles.css:714-725` | 2.1.1 | A failed history copy leaves only a button whose visible value is clamped to two lines. Keyboard users have no value-selection fallback. Confidence MED: code reviewed; browser behavior untested. | Reveal a read-only text control containing the complete value on copy failure, then focus and select it. |
| A04 | MEDIUM | `src/main.ts:241-242`, `src/main.ts:625`, `src/strings.ts:46-47` | 2.5.3 | When torch is on, visible label is “Light on” but accessible name stays “Flashlight”; the full visible label is absent from the name. Confidence HIGH: names are explicit in code. | Update the accessible name with the state, starting with “Light on”. |
| A05 SUSPECTED | MEDIUM | `src/main.ts:165`, `src/main.ts:234`, `src/main.ts:454`, `src/main.ts:501`, `src/styles.css:114-116` | 2.4.7 | Programmatic focus moves to headings with `tabindex=-1`, while CSS removes their focus outline. The visually hidden camera heading also receives focus. Confidence MED: focus and CSS are explicit; browser focus rendering untested. | Show focus on visible headings and focus a visible camera control when the camera opens. |

The video and viewfinder are intentionally excluded at `index.html:67`; decoded text appears in the result. Native buttons and dialogs provide role and keyboard behavior without custom ARIA widgets. No map, form, authentication, media soundtrack, or timed task exists in scope. No finding was assigned to those absent features.

## 3. Fix plan and concrete diffs

Builder applies these proposed changes. No app code was edited. Apply A01 and A02 first; both affect the core scan and copy path. The diffs show the required markup and flow; verify them in the target browsers before release.

A01 | Give each modal its own persistent live region; keep the page region for camera messages | S | Low visual risk, AT announcement timing needs device verification. Focus remains on Scan again or Copy in result, and on the History heading or active history control in history.

```diff
--- a/index.html
+++ b/index.html
@@
       <dialog id="result" class="sheet" aria-labelledby="result-heading">
+        <div id="result-live" class="visually-hidden" role="status" aria-atomic="true"></div>
@@
       <dialog id="history" class="panel" aria-labelledby="history-title">
+        <div id="history-live" class="visually-hidden" role="status" aria-atomic="true"></div>
--- a/src/main.ts
+++ b/src/main.ts
@@
   live: $("live"),
+  resultLive: $("result-live"),
+  historyLive: $("history-live"),
@@
 function announce(text: string): void {
+  const target = el.result.open ? el.resultLive : el.history.open ? el.historyLive : el.live;
   // Clearing first makes a repeated message count as a change.
-  el.live.textContent = "";
+  target.textContent = "";
   window.clearTimeout(liveTimer);
   liveTimer = window.setTimeout(() => {
-    el.live.textContent = text;
+    target.textContent = text;
   }, 100);
 }
```

A02 | Make the scanned value selectable through keyboard and switch control | M | Read-only control needs visual and text-scaling checks. On failed Copy, focus the value and select it. On successful Copy, retain focus on Copy.

```diff
--- a/index.html
+++ b/index.html
@@
-        <p id="result-value" class="value-label"></p>
+        <textarea id="result-value" class="value-label" aria-label="Scanned value" readonly rows="3"></textarea>
--- a/src/main.ts
+++ b/src/main.ts
@@
-  resultValue: $("result-value"),
+  resultValue: $<HTMLTextAreaElement>("result-value"),
@@
-  el.resultValue.textContent = value;
+  el.resultValue.value = value;
@@
   setCopyState(copied ? "copied" : "failed");
   announce(copied ? S.LIVE_COPY_OK : S.LIVE_COPY_FAIL);
+  if (!copied) {
+    el.resultValue.focus();
+    el.resultValue.select();
+  }
--- a/src/styles.css
+++ b/src/styles.css
@@
 .value-label {
+  display: block;
+  width: 100%;
+  resize: none;
+  border: 0;
```

A03 | Provide the same complete-value fallback in history | M | Adds a visible control only after copy failure; design must place it without obscuring the action row. Focus the fallback value and select it. Returning to a row or closing History should remove the fallback.

```diff
--- a/src/main.ts
+++ b/src/main.ts
@@
 async function copyRow(row: HTMLElement, meta: HTMLElement, value: string, metaText: string): Promise<void> {
   const copied = await copyText(value);
+  el.history.querySelector(".history-copy-fallback")?.remove();
@@
   announce(copied ? S.LIVE_ROW_COPIED : S.LIVE_ROW_FAILED);
+  if (!copied) {
+    const fallback = document.createElement("textarea");
+    fallback.className = "history-copy-fallback value-label";
+    fallback.setAttribute("aria-label", "Scan value to copy");
+    fallback.readOnly = true;
+    fallback.value = value;
+    fallback.rows = 3;
+    row.after(fallback);
+    fallback.focus();
+    fallback.select();
+  }
```

A04 | Keep the torch name aligned with visible text | S | No visual risk. Focus stays on the torch button; `aria-pressed` continues to expose state.

```diff
--- a/src/main.ts
+++ b/src/main.ts
@@
   el.ctrlLight.setAttribute("aria-pressed", String(camera.torchOn));
+  el.ctrlLight.setAttribute("aria-label", camera.torchOn ? S.CTRL_LIGHT_ON : S.CTRL_LIGHT);
   setControlLabel(el.ctrlLight, camera.torchOn ? S.CTRL_LIGHT_ON : S.CTRL_LIGHT);
```

A05 | Keep keyboard focus visible at view changes | S | Visible heading outlines affect design; designer should approve their appearance. Focus the History button when camera appears; keep visible heading focus for message and History.

```diff
--- a/src/main.ts
+++ b/src/main.ts
@@
-    if (wasHidden) el.cameraTitle.focus();
+    if (wasHidden) el.ctrlHistory.focus();
--- a/src/styles.css
+++ b/src/styles.css
@@
-[tabindex="-1"]:focus {
-  outline: none;
-}
```

## 4. Verification evidence

Automated scan baseline: not run; axe, Lighthouse, and Accessibility Insights were unavailable in this session. Automated scan final: not run; no app fix was applied. Automated coverage would be partial even if a scan passed. Browser accessibility-tree inspection was unavailable because the browser access host returned `The browser access host is unavailable`.

Code review: native dialog and button semantics, names, focus calls, status updates, media exposure, keyboard fallback paths, target sizing, reduced-motion rules, forced-colors rules, and reflow CSS. Screenshot review: 11 supplied iPhone images, including start, camera, result, history, empty history, and permission denial across both themes. The screenshots show visible action labels and no apparent clipping at their supplied viewport; they do not prove 320px reflow or 200% text sizing.

Contrast calculation: WCAG relative-luminance formula applied to source tokens, not pixel samples. Light body 16.44:1, dark body 15.98:1; light muted 5.78:1, dark muted 6.43:1; light success 5.39:1, dark success 9.51:1; light error 6.54:1, dark error 7.25:1; text on yellow `#FFD23F` 12.33:1. White camera text on the darkest possible 55% black overlay over white is 4.74:1. Secondary control borders calculate 3.26:1 light and 3.31:1 dark. These pairs meet the applicable 4.5:1 text and 3:1 component thresholds in [WCAG 2.2](https://www.w3.org/TR/WCAG22/#contrast-minimum), checked 2026-12-09. Camera imagery and actual rendered pixels were not sampled.

Code shows 64px camera controls, 48px or larger text buttons, and a reduced-motion rule that removes translation and scale (`src/styles.css:542-561`). Forced-colors rules add system-color borders (`src/styles.css:808-817`). Those observations do not replace browser tests.

Manual AT tests: none. No VoiceOver, TalkBack, keyboard-only browser walkthrough, voice control, or switch access was run. No real camera was available. No actual focus order, status speech, or copy selection was observed.

## 5. Residual risk and design decisions

Residual risk: A01-A03 could prevent blind, keyboard, or switch users from learning results or copying values when clipboard writes fail. Their browser and device behavior remains unverified. The sampled screenshots cannot establish zoom, reflow, forced-colors, or focus visibility.

Design decisions: A03 needs a visible full-value fallback in the History panel. A05 needs an approved focus treatment for focused message and History headings. Token contrast calculations do not require a palette change.

## 6. Docs and changelog

Only this audit report was added. No changelog or product docs changed because app behavior was not changed.

Unverified: A01, A02, A03, A05; axe/Lighthouse scan counts; actual screen-reader announcements and name/role/state; keyboard and switch copy fallback; iOS Safari and Android Chrome camera flows; 200% text, 320px reflow, forced-colors rendering, pixel contrast, focus visibility, voice control, and reduced-motion rendering. Real screen readers and a phone camera could not be run here.
