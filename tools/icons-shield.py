# SPDX-License-Identifier: AGPL-3.0-or-later
# Draws Capo's two icons from the Ancient Kingdom shield (AK Logos), not with Gemini: the shield is plain geometry
# (rim, field, boss, eight studs), so it is redrawn flat in the four key colours of ruling 187 and stays true to the logo.
#   python tools/icons-shield.py <out folder>     -> capo-emblem.png and capo-line.png, 1024 px on white
# Proportions are measured from AK Logos/2d4ded10-...png (1254 px): rim 555, field 450, studs on a ring of 315,
# stud 57, boss 160, all as fractions of the rim radius.
import math, sys
from pathlib import Path
from PIL import Image, ImageDraw

BLACK, BLUE, RED, GREEN, WHITE = (0, 0, 0), (0, 0, 255), (255, 0, 0), (0, 200, 0), (255, 255, 255)
SIZE, SS = 1024, 4                     # final size, supersampling
R = 0.44                               # rim radius, as a share of the canvas
FIELD, RING, STUD, BOSS = 450 / 555, 315 / 555, 57 / 555, 160 / 555

def disc(d, cx, cy, r, fill=None, outline=None, width=0):
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=fill, outline=outline, width=width)

def studs(r):
    for i in range(8):
        a = math.radians(-90 + 45 * i)
        yield math.cos(a) * RING * r, math.sin(a) * RING * r

def emblem(px):
    img = Image.new("RGB", (px, px), WHITE); d = ImageDraw.Draw(img)
    c, r = px / 2, px * R
    disc(d, c, c, r, fill=BLACK)                                   # rim
    disc(d, c, c, r * FIELD, fill=BLUE)                            # field
    for x, y in studs(r):
        disc(d, c + x, c + y, r * STUD, fill=BLACK)                # studs
    disc(d, c, c, r * BOSS, fill=RED)                              # boss
    hl = r * BOSS * 0.62                                           # small green glint on the boss
    d.arc((c - hl, c - hl, c + hl, c + hl), 200, 250, fill=GREEN, width=round(px * 0.022))
    return img

def line(px):
    img = Image.new("RGB", (px, px), WHITE); d = ImageDraw.Draw(img)
    c, r = px / 2, px * R
    w = round(px * 0.03)                                           # stroke weight of the line set (about T887's)
    disc(d, c, c, r, outline=BLACK, width=round(w * 1.4))          # rim, outer edge: the heavy rim
    disc(d, c, c, r * FIELD, outline=BLACK, width=w)               # rim, inner edge
    for x, y in studs(r):
        disc(d, c + x, c + y, r * STUD * 0.8, fill=BLUE)            # studs: small solid dots (rings close up at this weight)
    disc(d, c, c, r * BOSS, outline=RED, width=w)                  # boss
    hl = r * BOSS * 0.6                                            # highlight arc on the boss
    d.arc((c - hl, c - hl, c + hl, c + hl), 200, 250, fill=GREEN, width=w)
    return img

if __name__ == "__main__":
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "."); out.mkdir(parents=True, exist_ok=True)
    for name, fn in (("capo-emblem", emblem), ("capo-line", line)):
        fn(SIZE * SS).resize((SIZE, SIZE), Image.LANCZOS).save(out / f"{name}.png")
        print(out / f"{name}.png")
