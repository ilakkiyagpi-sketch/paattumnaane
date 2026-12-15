"""Draw the tanpura app icon as PNG (192, 512) with only the standard library."""
import pathlib
import struct
import zlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
BG, CREAM, ACC = (0x7a, 0x2e, 0x12), (0xf6, 0xe3, 0xd4), (0xb3, 0x54, 0x1e)


def color_at(x, y):
    # coordinates in the 512 design space (same shapes as icons/icon.svg)
    def ell(cx, cy, rx, ry):
        return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
    if ell(256, 360, 62, 52):
        return ACC
    if ell(256, 360, 105, 90) or (244 <= x <= 268 and 70 <= y <= 320) or (x - 256) ** 2 + (y - 78) ** 2 <= 22 ** 2:
        return CREAM
    return BG


def png(size, path):
    s = 512 / size
    rows = []
    for j in range(size):
        row = bytearray([0])
        for i in range(size):
            # 2x2 supersampling for smooth edges
            acc = [0, 0, 0]
            for dx in (0.25, 0.75):
                for dy in (0.25, 0.75):
                    c = color_at((i + dx) * s, (j + dy) * s)
                    for k in range(3):
                        acc[k] += c[k]
            row += bytes(v // 4 for v in acc)
        rows.append(bytes(row))
    raw = zlib.compress(b"".join(rows), 9)

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)) + chunk(b"IDAT", raw) + chunk(b"IEND", b"")
    path.write_bytes(data)


for n in (192, 512):
    png(n, ROOT / "icons" / f"icon-{n}.png")
print("icons written")
