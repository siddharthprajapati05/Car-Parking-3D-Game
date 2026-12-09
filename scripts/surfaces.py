"""Generate original, tileable compressed color textures with Python and cwebp."""
from pathlib import Path
import math
import random
import subprocess
import struct
import zlib

SIZE = 512
OUT = Path(__file__).resolve().parents[1] / "public" / "textures"

def gravel(concrete):
    rng = random.Random(11 if concrete else 55)
    pixels = bytearray()
    for y in range(SIZE):
        for x in range(SIZE):
            u, v = x / SIZE * math.tau, y / SIZE * math.tau
            variation = 3 * math.sin(3*u + 2*v) + 2 * math.sin(7*u - 9*v)
            fleck = rng.random()
            if concrete:
                tone = 174 + variation + rng.gauss(0, 7) - (23 if fleck < .023 else 0)
                for sx, sy, radius in ((.18,.47,.07),(.54,.87,.11),(.78,.33,.15)):
                    d = math.hypot(min(abs(x/SIZE-sx),1-abs(x/SIZE-sx)),
                                   min(abs(y/SIZE-sy),1-abs(y/SIZE-sy)))
                    tone -= 12 * math.exp(-((d/radius)**2)*2)
                color = [tone+3, tone+2, tone]
            else:
                tone = 115 + variation + rng.gauss(0, 16) + (37 if fleck > .962 else 0)
                for sx, sy, radius in ((.22,.18,.10),(.48,.73,.09),(.75,.40,.16)):
                    d = math.hypot(min(abs(x/SIZE-sx),1-abs(x/SIZE-sx)),
                                   min(abs(y/SIZE-sy),1-abs(y/SIZE-sy)))
                    tone -= 10 * math.exp(-((d/radius)**2)*2)
                color = [tone, tone+1, tone+3]
            pixels.extend(max(0, min(255, round(channel))) for channel in color)
    return pixels

def png(pixels):
    def chunk(name, data):
        return struct.pack("!I", len(data)) + name + data + struct.pack("!I", zlib.crc32(name + data))
    stride = SIZE * 3
    scanlines = b"".join(b"\x00" + pixels[i:i+stride] for i in range(0, len(pixels), stride))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack("!IIBBBBB", SIZE,SIZE,8,2,0,0,0))
            + chunk(b"IDAT", zlib.compress(scanlines)) + chunk(b"IEND", b""))

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, concrete in (("asphalt", False), ("concrete", True)):
        subprocess.run(["cwebp","-quiet","-q","84","-o",str(OUT/f"{name}.webp"),"--","-"],
                       input=png(gravel(concrete)),check=True)
