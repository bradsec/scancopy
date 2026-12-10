"""Writes a Y4M clip of barcodes for Chromium's fake camera.

Used only by scripts/screens.mjs. Usage:
  python3 make-test-video.py OUT.y4m [ITEM@Y ...]
With no ITEM, one EAN-13 sits at the frame centre. Each ITEM is "ean" or a
text file of 0/1 rows (1 dark) for a 2D symbol, centred horizontally with
its centre at video row Y. Each code gets its own white label.
"""
import sys

L = ["0001101", "0011001", "0010011", "0111101", "0100011",
     "0110001", "0101111", "0111011", "0110111", "0001011"]
G = [code.translate(str.maketrans("01", "10"))[::-1] for code in L]
R = [code.translate(str.maketrans("01", "10")) for code in L]
PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG",
          "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"]


def ean13_modules(digits: str) -> str:
    first, left, right = int(digits[0]), digits[1:7], digits[7:]
    bits = "101"
    for parity, d in zip(PARITY[first], left):
        bits += (L if parity == "L" else G)[int(d)]
    bits += "01010"
    for d in right:
        bits += R[int(d)]
    return bits + "101"


def main() -> None:
    out = sys.argv[1]
    items = sys.argv[2:] or ["ean@360"]
    width, height = 1280, 720
    luma = bytearray([70]) * (width * height)  # grey table

    def paint(x0: int, y0: int, rows: list[str], module_w: int, module_h: int, quiet: int) -> None:
        w, h = len(rows[0]) * module_w, len(rows) * module_h
        for y in range(max(0, y0 - quiet), min(height, y0 + h + quiet)):
            for x in range(max(0, x0 - quiet), min(width, x0 + w + quiet)):
                inside = x0 <= x < x0 + w and y0 <= y < y0 + h
                dark = inside and rows[(y - y0) // module_h][(x - x0) // module_w] == "1"
                luma[y * width + x] = 20 if dark else 235

    for item in items:
        kind, _, centre = item.partition("@")
        cy = int(centre or height // 2)
        if kind == "ean":
            rows, module_w, module_h = [ean13_modules("4006381333931")], 2, 150
        else:
            with open(kind) as f:
                rows = [line.strip() for line in f if line.strip()]
            module_w = module_h = 5
        w, h = len(rows[0]) * module_w, len(rows) * module_h
        paint((width - w) // 2, cy - h // 2, rows, module_w, module_h, 30)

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
