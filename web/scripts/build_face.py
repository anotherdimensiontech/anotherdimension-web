"""Sample the face from the cube-wave art into a voxel grid for the 3D hero.

Output: public/art/face.json, {"cell": n, "data": base64 of 6 bytes per voxel: gx, gy, r, g, b, lum}.
Usage: python3 -I scripts/build_face.py public/art/cubewave-colour.jpg public/art/face.json [cell]
"""
import base64
import json
import sys
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
cell = int(sys.argv[3]) if len(sys.argv) > 3 else 5
art = Image.open(src).convert("RGB")
# Face region of the 1213x605 art (the profile on the right).
face = art.crop((905, 30, art.size[0], art.size[1]))
gw, gh = face.size[0] // cell, face.size[1] // cell
small = face.resize((gw, gh), Image.BOX)
buf = bytearray()
for gy in range(gh):
    for gx in range(gw):
        r, g, b = small.getpixel((gx, gy))
        lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
        if lum < 0.16:
            continue
        buf += bytes([gx, gy, r, g, b, int(lum * 255)])
open(out, "w").write(json.dumps({"cell": cell, "data": base64.b64encode(bytes(buf)).decode()}))
print(f"grid {gw}x{gh}, voxels {len(buf)//6}, bytes {len(buf)}")
