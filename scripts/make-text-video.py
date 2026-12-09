"""Writes a Y4M clip of a printed document line for Chromium's fake camera.

Used only by scripts/screens.mjs for Text mode. Needs Pillow and a TrueType
font (DejaVu Sans by default, or set TEXT_VIDEO_FONT).
Usage: python3 make-text-video.py OUT.y4m
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

FONT = os.environ.get("TEXT_VIDEO_FONT", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")


def main() -> None:
    out = sys.argv[1]
    width, height = 1280, 720
    image = Image.new("L", (width, height), 70)  # grey table
    draw = ImageDraw.Draw(image)
    draw.rectangle((140, 120, width - 140, height - 120), fill=235)  # paper

    small = ImageFont.truetype(FONT, 22)
    line = ImageFont.truetype(FONT, 32)
    draw.text((width // 2, 210), "Quality inspection summary", font=small, fill=60, anchor="mm")
    # The app's guide sits at 42% of the camera height, which is the same
    # 42% of this frame on a phone or tablet with object-fit: cover.
    text = "Report QP123456789 ref 55"
    left = width // 2 - draw.textlength("Report ", font=line) - draw.textlength("QP123456789", font=line) / 2
    draw.text((left, round(height * 0.42)), text, font=line, fill=20, anchor="lm")
    draw.text((width // 2, 420), "Checked by line 4, batch 2026-11", font=small, fill=60, anchor="mm")

    luma = image.tobytes()
    chroma = bytes([128]) * ((width // 2) * (height // 2))
    with open(out, "wb") as f:
        f.write(f"YUV4MPEG2 W{width} H{height} F10:1 Ip A1:1 C420jpeg\n".encode())
        for _ in range(10):
            f.write(b"FRAME\n")
            f.write(luma)
            f.write(chroma)
            f.write(chroma)


if __name__ == "__main__":
    main()
