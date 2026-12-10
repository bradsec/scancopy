"""Create a printed page, dark page or blank Y4M clip for Read camera checks."""

import os
import sys

from PIL import Image, ImageDraw, ImageFont

FONT = os.environ.get("READ_VIDEO_FONT", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")


def main() -> None:
    width, height = 1280, 720
    image = Image.new("L", (width, height), 235)
    if "--blank" not in sys.argv:
        draw = ImageDraw.Draw(image)
        heading = ImageFont.truetype(FONT, 32)
        body = ImageFont.truetype(FONT, 25)
        lines = [
            ("DIRECTIONS", heading),
            ("Read every word.", body),
            ("Keep this label dry.", body),
            ("1. Open the pack.", body),
            ("2. Mix with water.", body),
        ]
        for index, (line, font) in enumerate(lines):
            draw.text((width // 2, 235 + index * 48), line, font=font, fill=15, anchor="mm")
    if "--dark" in sys.argv:
        # An underexposed page: the paper falls to luma 30.
        image = image.point(lambda value: value * 30 // 235)
    luma = image.tobytes()
    chroma = bytes([128]) * ((width // 2) * (height // 2))
    with open(sys.argv[1], "wb") as output:
        output.write(f"YUV4MPEG2 W{width} H{height} F10:1 Ip A1:1 C420jpeg\n".encode())
        for _ in range(10):
            output.write(b"FRAME\n")
            output.write(luma)
            output.write(chroma)
            output.write(chroma)


if __name__ == "__main__":
    main()
