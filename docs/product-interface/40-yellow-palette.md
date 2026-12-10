# Yellow palette restoration

## Direction and scope

Operate mode: restore the original yellow accent for scanning controls, status markers, and app icons. The existing slate light and dark surfaces, text, borders, error colors, layout, type, spacing, copy, URLs, and behavior remain unchanged. Read mode logic remains unchanged.

## Changes

- `src/styles.css`: restored yellow accent, tint, camera, and focus tokens in both themes. Reinstated the dark edge on yellow controls over light surfaces. Used darker gold for the light panel progress fill and a dark camera progress track so the yellow fill reads over bright video. Outlined checked switch tracks and thumbs.
- `src/main.ts`: changed the frozen-frame outline to yellow with dark ink edge.
- `public/favicon.svg`, `public/icons/icon.svg`, `scripts/icons.sh`: restored yellow background and dark glyph. Regenerated all PNG icons and the Open Graph image without changing glyph paths or copy.
- `DESIGN.md`: updated the color system and measured ratios. Manifest and theme-color meta values were already slate, so they did not change.

## Contrast audit

WCAG relative-luminance calculation on declared opaque colors. Ratios below are foreground or required cue against adjacent background. Text targets 4.5:1; required control cues target 3:1. Camera chrome uses black at 55% opacity; the 3.28:1 figure is its brightest case over white video.

| Pair | Light | Dark | Use |
|---|---:|---:|---|
| Dark ink on yellow default, hover, active | 12.33:1, 10.85:1, 9.60:1 | same | Button, selected mode, badge, icon |
| Yellow against surface | 1.44:1 | 10.13:1 | Fill alone needs an edge in light theme |
| Accent edge against surface | 17.80:1 | 10.13:1 | Primary button, Active tag, checked switch |
| Text on accent tint | 16.14:1 | 11.55:1 | Active row and option hover |
| Muted text on accent tint | 6.85:1 | 4.94:1 | Supporting text |
| Focus ring on page background | 17.01:1 | 10.13:1 against dark surface | Keyboard focus |
| Focus ring on accent tint | 16.10:1 | 8.77:1 | Keyboard focus |
| Panel progress fill against divider | 4.65:1 | 7.17:1 | Thin progress cue |
| Yellow against black camera chrome over white video | 3.28:1 | same | Selected control and camera progress |
| Yellow against black | 14.54:1 | same | Lock corners |
| Dark ink on white | 17.80:1 | same | Read shutter and icon glyph |

All uses of accent, tint, camera, and focus tokens in `src/styles.css` were reviewed. Yellow on a light surface is not used as a required cue without a contrasting edge or track. The camera progress contrast figure is a calculated bound for a white frame, not a measured video sample.

## Findings

None from the reviewed screenshots.

## Verification

- `rtk npm test`: 80 passed, 0 failed.
- `rtk npm run build`: TypeScript and Vite passed.
- `rtk proxy sh scripts/icons.sh`: exited 0. Inkscape emitted dconf read-only warnings; all six PNG outputs were created, with expected sizes and yellow icon corners.
- Indigo-value search across `src`, `public`, `scripts`, `index.html`, `DESIGN.md`, and `README.md`: no matches.
- `rtk git diff --check`: passed.
- Screens command in `20-session.md`: passed, including Read capture, cancel, blank failure, and Barcode/Text checks. Reviewed start, scanning with mode switch, chooser, and Read camera screenshots in both themes. Also generated 320px phone, tablet, and landscape captures.

Docs touched: `DESIGN.md` color system and this report. Changelog: none exists.

## Unverified

- Real iOS Safari and Android Chrome display, camera image contrast across arbitrary scenes, touch hover behavior, keyboard focus, reduced motion, and font fallback were not checked on devices this session. Check these on the target devices before release.
