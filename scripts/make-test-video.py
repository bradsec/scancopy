"""Writes a Y4M clip of an EAN-13 barcode for Chromium's fake camera.

Used only by scripts/screens.mjs. Usage: python3 make-test-video.py OUT.y4m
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
    width, height, module, bar_h = 1280, 720, 2, 150
    bits = ean13_modules("4006381333931")
    code_w = len(bits) * module
    x0, y0 = (width - code_w) // 2, height // 2 - bar_h // 2
    paper = (x0 - 30, y0 - 30, x0 + code_w + 30, y0 + bar_h + 30)

    luma = bytearray()
    for y in range(height):
        for x in range(width):
            value = 70  # grey table
            if paper[0] <= x < paper[2] and paper[1] <= y < paper[3]:
                value = 235
                if y0 <= y < y0 + bar_h and x0 <= x < x0 + code_w:
                    if bits[(x - x0) // module] == "1":
                        value = 20
            luma.append(value)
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
