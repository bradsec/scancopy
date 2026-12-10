# Handoff (2026-12-10)

Read mode was removed at the user's request ("The Read photo functionality doesn't work well can we just remove it and leave the code and text scan"). Source, tests, scripts and README went back to the pre-Read state (3e7b5f8), keeping the yellow palette (40-yellow-palette.md) and the spacing fixes that apply to Barcode, Text, chooser and History (41-spacing-pass.md: S1, S5, S8, S9, S10). Docs 30-35 stay as a record of the attempt; the Read code is in git history up to 7fe1053.

Known leftover: browsers that saved reads keep that localStorage entry; nothing reads it now.

No open tasks. T13 (offline service worker) was planned for Read assets; if offline support is still wanted, plan it for Barcode and Text.

Working rules for this project:
- Roles workflow: role file verbatim at the start of each step's prompt, step outputs in docs/product-interface/NN-*.md, lead owns git, commit and push after each verified step.
- samplephotos/ is git-excluded via .git/info/exclude; never commit it.
- Screens command: PLAYWRIGHT_MODULE=/home/mark/.npm/_npx/420ff84f11983ee5/node_modules/playwright/index.mjs node scripts/screens.mjs (about 10 minutes).
