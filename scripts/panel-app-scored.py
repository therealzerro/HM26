"""panel_app.png: "RANKED · EXPLAINED · VERIFIED" becomes "SCORED · EXPLAINED · VERIFIED" (Ledger 2026-12-19, 9:30 AM ET). Same art, same size.

Only the first word changes. Its R, E and D are the old letters; S, C and O are set in Inter, the line's own face, at its height and in its gold.

  python3 scripts/panel-app-scored.py <the 2026-12-19 panel_app.png> <out.png> <Inter_600SemiBold.ttf>
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

old, out, face = sys.argv[1:4]
src = np.asarray(Image.open(old).convert('RGB')).astype(np.float32)
img = src.copy()
Y0, Y1, X0, X1 = 550, 590, 403, 557      # R A N K, with room; E (560) and D (594) are not touched
TOP, BOT = 557, 582                      # the capitals

# 1. The ground under the four letters, from the clear rows above and below, with the ground's own grain.
def soft(r):
    k = np.ones(15) / 15
    return np.stack([np.convolve(np.pad(r[:, c], 7, mode='edge'), k, mode='valid') for c in range(3)], axis=1)
a, b = soft(src[Y0 - 6:Y0, X0:X1].mean(0)), soft(src[Y1:Y1 + 6, X0:X1].mean(0))
t = np.linspace(0, 1, Y1 - Y0)[:, None, None]
smooth = a[None] * (1 - t) + b[None] * t
below = src[Y1 + 4:Y1 + 4 + (Y1 - Y0), X0:X1]
ground = np.clip(smooth + below - np.stack([soft(r) for r in below]), 0, 255)
light = np.clip(src[Y0:Y1, X0:X1] - smooth, 0, None); light[light.max(axis=2) < 12] = 0

# 2. The gold, row by row, from the E's upright.
ink = np.stack([src[min(max(y, TOP + 1), BOT - 1), 561:564].mean(0) for y in range(Y0, Y1)])[:, None, :]

# 3. S, C, O at eight times over size; the R moves.
S = 8
font = ImageFont.truetype(face, 100); h = font.getbbox('E')[3] - font.getbbox('E')[1]
font = ImageFont.truetype(face, round(100 * (BOT - TOP + 1) * S / h)); base = font.getbbox('E')[3]
def width(c): q = font.getbbox(c); return (q[2] - q[0]) / S
R = (409, 430); w = [width('S'), width('C'), width('O'), R[1] - R[0]]
gap = (560 - 409 - sum(w)) / 4
new, x = ground, 409.0
for i, c in enumerate('SCO'):
    g = Image.new('L', ((X1 - X0) * S, (Y1 - Y0) * S), 0)
    ImageDraw.Draw(g).text(((x - X0) * S - font.getbbox(c)[0], (BOT + 1 - Y0) * S - base), c, font=font, fill=255)
    m = np.asarray(g.resize((X1 - X0, Y1 - Y0), Image.LANCZOS)).astype(np.float32)[:, :, None] / 255
    new = new * (1 - m) + ink * m
    x += w[i] + gap
at = round(x) - 2 - X0
new[:, at:at + 25] += light[:, R[0] - 2 - X0:R[0] + 23 - X0]
img[Y0:Y1, X0:X1] = np.clip(new, 0, 255)
Image.fromarray(img.astype(np.uint8)).save(out, optimize=True)
print('gap', round(gap, 1))
