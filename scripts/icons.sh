#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

cp public/icons/icon.svg public/favicon.svg
for size in 32 180 192 512; do
  case "$size" in
    32) output=public/favicon-32.png ;;
    180) output=public/apple-touch-icon.png ;;
    *) output="public/icon-$size.png" ;;
  esac
  inkscape public/icons/icon.svg --export-width="$size" --export-height="$size" --export-filename="$output" >/dev/null
  magick "$output" -alpha off -define png:color-type=2 "$output"
done

magick -size 512x512 xc:'#FFD23F' \
  \( public/icon-512.png -resize 400x400 \) \
  -gravity center -composite public/icon-maskable-512.png

og_svg=$(mktemp public/og-image.XXXXXX.svg)
trap 'rm -f "$og_svg"' EXIT HUP INT TERM
cat > "$og_svg" <<'SVG'
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#F6F6F3"/>
  <image x="110" y="135" width="360" height="360" xlink:href="icons/icon.svg"/>
  <text x="520" y="300" fill="#16181A" font-family="DejaVu Sans, sans-serif" font-size="96" font-weight="700">scancopy</text>
  <text x="525" y="370" fill="#16181A" font-family="DejaVu Sans, sans-serif" font-size="29">Scan a barcode or text. Copy it.</text>
</svg>
SVG
inkscape "$og_svg" --export-width=1200 --export-height=630 --export-filename=public/og-image.png >/dev/null
magick public/og-image.png -alpha off -define png:color-type=2 public/og-image.png
