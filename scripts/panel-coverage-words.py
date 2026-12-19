"""panel_coverage.png: "40+ STATES & PROVINCES" becomes "42 STATES & PROVINCES" (Ledger 2026-12-19, 5:55 AM ET). Same art, same size.

The words are pixels. Every letter that stays is the old one, moved to keep the line centred; only the "2" is new. The banner's face is not in
the repo and no banner holds a "2", so it is drawn to the line's own height, stroke and colour. The number comes in as an argument:
__tests__/coverageCount.test.ts holds the words on the banner to the one count (constants/coverage.ts).

  python3 scripts/panel-coverage-words.py <the 2026-07-27 panel_coverage.png> <out.png>
"""
import sys
import numpy as np
from PIL import Image, ImageDraw

old, out = sys.argv[1:3]
src = np.asarray(Image.open(old).convert('RGB')).astype(np.float32)
img = src.copy()
Y0, Y1, X0, X1 = 914, 967, 1262, 2430          # the small line, with room
TOP, BOT = 922, 958                             # its capitals

# 1. The ground under the line, from the clear rows above and below it, with the ground's own grain.
def soft(r):
    k = np.ones(31) / 31
    return np.stack([np.convolve(np.pad(r[:, c], 15, mode='edge'), k, mode='valid') for c in range(3)], axis=1)
a, b = soft(src[Y0 - 8:Y0, X0:X1].mean(0)), soft(src[Y1:Y1 + 8, X0:X1].mean(0))
t = np.linspace(0, 1, Y1 - Y0)[:, None, None]
smooth = a[None] * (1 - t) + b[None] * t
below = src[Y1 + 10:Y1 + 10 + (Y1 - Y0), X0:X1]
ground = np.clip(smooth + below - np.stack([soft(r) for r in below]), 0, 255)
light = np.clip(src[Y0:Y1, X0:X1] - smooth, 0, None)   # the letters alone, as light over the ground
light[light.max(axis=2) < 10] = 0

# 2. The "2", eight times over size.
ink = np.median(src[TOP:BOT, 1794:1817][src[TOP:BOT, 1794:1817][:, :, 1] > 150], axis=0)
S, W, H, st = 8, 21, BOT - TOP + 1, 5.6
g = Image.new('L', (int((W + 2) * S), int((H + 2) * S)), 0); d = ImageDraw.Draw(g)
def dot(x, y): r = st / 2 * S; d.ellipse([(x + 1) * S - r, (y + 1) * S - r, (x + 1) * S + r, (y + 1) * S + r], fill=255)
h = st / 2; cx, cy, rx, ry = W / 2, 10.4, W / 2 - h, 10.4 - h
for q in np.linspace(180, 385, 900): dot(cx + rx * np.cos(np.radians(q)), cy + ry * np.sin(np.radians(q)))
ex, ey = cx + rx * np.cos(np.radians(25)), cy + ry * np.sin(np.radians(25))
for q in np.linspace(0, 1, 900): dot(ex + (h + .3 - ex) * q, ey + (H - h - 1.5 - ey) * q)
d.rectangle([S, (H - st + 1) * S, (W + 1) * S, (H + 1) * S], fill=255)                # the foot
d.rectangle([0, (11.6 + 1) * S, (st + 1) * S, (13.5 + 1) * S], fill=0)                  # the hook ends square, like the 3's
two = np.asarray(g.resize((W + 2, H + 2), Image.LANCZOS)).astype(np.float32)[:, :, None] / 255

# 3. Laid again: the left part 15 to the right, the right part 15 to the left.
new = ground.copy()
def lay(x0, x1, by): new[:, x0 + by - X0:x1 + by - X0] += light[:, x0 - X0:x1 - X0]
lay(1266, 1821, 15); lay(1893, 2426, -15)
x, y = 1825 + 15 - 1 - X0, TOP - 1 - Y0
new[y:y + H + 2, x:x + W + 2] = new[y:y + H + 2, x:x + W + 2] * (1 - two) + ink * two
img[Y0:Y1, X0:X1] = np.clip(new, 0, 255)
Image.fromarray(img.astype(np.uint8)).save(out, optimize=True)
