# Handoff (2026-12-10)

State at HEAD a1b3bc6 (pushed to origin/main, GitHub Pages deploys from main).

Done and pushed: pinch zoom + reset + badge; Barcode Type lock and multi-code chooser (docs 21-25); yellow palette and icons (40); Read mode text only (docs 30-35, 34-read-build-logic.md): logic T1-T6, capture T7, reader T8, read aloud T12, review fixes F1-F9, hints/failure causes/Add more T10, saved reads in History T14, iPhone fix round B1 (dock layout) and B2 (column reading order).

Spacing pass done and pushed (docs/product-interface/41-spacing-pass.md). Open user calls from it: two yellow primary buttons in the reader dock (Read aloud and Done); 'Read aloud' may wrap at 390px.

Next tasks (plan docs/product-interface/33-read-plan.md, "Scope change" section applies):
1. T13 offline service worker (R5).
2. T15 final screens run, accessibility audit (roles/design/accessibilityauditor.md; include lead note N4 in 34a-lead-notes.md: Read sheet announcements may go to an inert live region), and an iPhone check list for the user.

Working rules for this project:
- Roles workflow: role file verbatim at the start of each step's prompt (Claude subagent or Codex brief), step outputs in docs/product-interface/NN-*.md, lead owns git, commit and push after each verified step.
- Codex via jev-codex-run.js is preferred; if Codex hits its usage limit, run the same brief on a Claude subagent.
- Commits under the user's identity, no co-author trailers.
- samplephotos/ holds 26 of the user's iPhone label photos, git-excluded via .git/info/exclude; never commit them. Prepared 2000px PNGs: /tmp/claude-1000/s/203469869967/scratchpad/probe/prepared/.
- Screens command: PLAYWRIGHT_MODULE=/home/mark/.npm/_npx/420ff84f11983ee5/node_modules/playwright/index.mjs node scripts/screens.mjs (about 10 minutes).
