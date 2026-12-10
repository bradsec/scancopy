# Change review: Text-mode "code" pattern (uncommitted diff vs HEAD, PNGs excluded)

Change (inferred): replace "starts" pattern with "code" (prefix, suffix, length, Letters/Numbers switches), migrate stored records, cover-size video in JS.

Verdict: CHANGES REQUIRED (C1, C2, C3), confidence HIGH (each reproduced by running findMatches/buildPattern). Impact medium, likelihood high for C1, protection low (no test covers the failing inputs), recoverability easy (pattern is re-creatable; no stored-data damage found).

## Findings
C1 | HIGH | src/patterns.ts:204-206 | chars rule is tested against prefix+suffix too, so a literal prefix/suffix that conflicts with the switches makes a pattern that can never match, and buildPattern accepts it with no error | prefix "SN" + Numbers only -> "SN12345" no match (verified []); prefix "INV2024" + Letters only -> "INV2024ABC" no match | apply alpha/digits/alnum checks to the middle only, or reject in buildPattern when prefix/suffix chars violate chars (new error string) | HIGH
C2 | HIGH | src/patterns.ts:199-201 | prefix and suffix may overlap, and the returned value is rebuilt as prefix+middle+suffix, so it differs from the scanned text | prefix "AB", suffix "BC", no length, token "ABC" returns "ABBC" (verified) | require token.length >= prefix.length + suffix.length before slicing (also stops slice(p, -s) going negative); better, return token.slice(0,p)+middle+token.slice(-s) only after that guard | HIGH
C3 | MEDIUM | src/patterns.ts:186,198 | trimSentencePunctuation strips "." from both ends before prefix/suffix tests, but "." is an allowed prefix/suffix char | suffix "." with "AB12." or prefix "." with ".AB12" never matches (verified []) | drop "." from the accepted prefix/suffix set, or match prefix/suffix against the untrimmed chunk | HIGH
C4 | MEDIUM | src/patterns.ts:200 | digit-lookalike rewrite runs on every alnum run in the middle, now also under chars "alnum"/"alpha" where letters are expected; a literal prefix/suffix is preserved (OK) but a trailing/standalone run is not | alnum, token "X-12B" returns "X-128" (verified); "A-" prefix + "A-12B" returns "A-128". Pre-existing for "starts" but alnum mode makes it common | skip normalizeDigits when chars is "alnum" or "alpha"; keep for "any"/"digits" | MED
C5 | MEDIUM | src/main.ts:1111, 981-984 | guideCrop assumes #video box == videoW*scale x videoH*scale (matches sizeVideoCover; math checks out). But the box is only re-sized on loadedmetadata, window resize, orientationchange, visualViewport resize. No listener for the video "resize" event, and object-fit is now "fill", so a stale size stretches the picture instead of cropping | iOS rotation: window resize fires before the stream swaps videoWidth/videoHeight; box keeps old ratio, video distorted and guide crop maps wrongly until next resize | add `el.video.addEventListener("resize", sizeVideoCover)` (device-only, unverified here) | MED
C6 | MEDIUM | src/patterns.ts:325-337, src/main.ts:1370 | migrated legacy prefixes of 17-63 chars are kept, but the form input has maxlength 16 and buildPattern rejects >16: editing such a pattern shows a prefix error with no way to submit unchanged | stored {"kind":"starts","letters":<40 chars>} then Edit | accept the legacy length in the form (maxlength 63 only when prefilled) or truncate-and-warn; low practical likelihood | MED
C7 | LOW | src/patterns.ts:199 vs 94-96 | suffix-only token equal to the suffix matches ("S" matches suffix "S", verified) while prefix-only requires at least one more char; buildPattern also allows suffix-only length == suffix.length | require a non-empty middle when prefix or suffix is set | MED
C8 | LOW | src/styles.css:1286-1300 | switch uses appearance:none with background colour only; in forced-colors mode track and thumb collapse to system colours, so on/off is conveyed only by thumb offset, with no border | Windows High Contrast | add `border: 2px solid` (or `@media (forced-colors: active)` with ButtonText/Highlight fills) | LOW
C9 | LOW | index.html:206 | `novalidate` removed from #pattern-form with no constraint attributes on the visible fields; no effect today, but unrelated to the intent and enables native bubbles if a `required` is added | restore `novalidate` | MED
C10 | LOW | tests/patterns.test.ts | no test for C1-C4, C6 (overlap, conflicting prefix+chars, "." edges, 17-63 char legacy) | add cases | HIGH

## Checked, no finding
- Migration: old {"kind":"starts"} maps to code/any with prefix, length; length<=letters rejected; non-integer (1.5) returns null; malformed code records (non-string prefix/suffix, untrimmed, NaN, empty rule) return null. Code record with prefix>16, no suffix, chars any, falls back to legacyStart (alnum only), others go through buildPattern.
- Literal prefix/suffix are never normalized (value = prefix + middle + suffix, with C2 caveat).
- CSP: `el.video.style.setProperty` is CSSOM, allowed under style-src 'self'; no inline style attributes added. index.html and public/_headers unchanged.
- Switch a11y: native input type=checkbox role=switch inside a label, fieldset+legend, aria-describedby help; 48px label height; focus ring on .keyboard-input only (matches the project pattern).
- guideCrop vs sizeVideoCover: scale = max(view/video) equals the CSS box scale; center offset zero; clamping intact. Before loadedmetadata the vars are unset (box 100%, fill) but textTick returns early while videoWidth is 0.
- .camera overflow: clip is fine in modern Safari/Chrome (Safari 16+); older engines treat unknown value as visible (unverified on device).

## Checks
- `rtk npm test`: 33 pass, 0 fail.
- `rtk npm run build`: built OK (vite, 91 ms).
- Reproductions: scratch script in the scratchpad, calling findMatches/buildPattern/parsePattern directly.

## Not verified
- Real iOS/Android behavior (C5, C8, overflow: clip). screens.mjs not run.

## Fix round

- C1: Check `chars` against the middle only. Tests cover numeric and letter middles with conflicting literal prefixes, plus an alphanumeric middle with literal ends.
- C2: Require a middle character before slicing, so overlapping ends cannot reconstruct text that was not scanned. Test covers `AB` + `BC` against `ABC` and `ABXBC`.
- C3: Reject `.` in literal starts and ends; update field help, errors, and README. Tests cover both invalid ends and retained `- _ /` support.
- C4: Normalize digit lookalikes only for `any` and `digits`; leave literal ends untouched. Tests cover `alpha` and `alnum` middles; existing tests cover `any` and `digits` normalization.
- C5: Recalculate video cover size on the video `resize` event. The existing crop and frozen-frame paths read the current video dimensions. Build and screen layout checks pass; device rotation remains untested.
- C6: Drop legacy Starts with prefixes over 16 characters, including serialized code records from that migration. Tests cover parsing and dropping invalid stored entries.
- C7: Require a middle character for suffix-only patterns, including fixed lengths. Tests cover suffix-only matching and length validation.
- C8: Add 1px track and thumb borders, with system border colors in forced-colors mode. Build and screen layout checks pass; forced-colors hardware remains untested.
- C9: Restore `novalidate` on `#pattern-form`. Build and screen layout checks pass.
- C10: Add focused regression tests for C1, C2/C7, C3, C4, and C6. `rtk npm test`: 36 pass, 0 fail.
