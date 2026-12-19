"""panel_app.png: "SIX SIGNALS. EVERY MORNING." becomes "SIX SIGNALS A DAY." (Ledger 2026-12-19, 4:40 AM ET, item 2).

The words are pixels of a generated picture, so nothing can be typed again. The old words are taken out of the dark ground and the new ones are
set from letters already drawn: A, Y and the full stop from this banner, D from its sister banner panel_cadence.png (same face).
The art, the size and the gold line stay as they are.

  python3 scripts/panel-app-words.py <the 2026-08-19 panel_app.png> <panel_cadence.png> <out.png>
"""
import sys
import numpy as np
from PIL import Image

old, sister, out = sys.argv[1:4]
src = np.asarray(Image.open(old).convert('RGB')).astype(np.float32)
cad = Image.open(sister).convert('RGB')
img = src.copy()

# 1. The ground under "SIGNALS." 's stop and "EVERY MORNING.": from the clear rows above and below, with the ground's own fine grain.
x0, x1, y0, y1 = 835, 1450, 441, 534
top, bottom = src[y0 - 8:y0, x0:x1].mean(axis=0), src[y1:y1 + 8, x0:x1].mean(axis=0)
def soft(row):   # a lit dot on the edge row must not become a stripe
    k = np.ones(25) / 25
    return np.stack([np.convolve(np.pad(row[:, c], 12, mode='edge'), k, mode='valid') for c in range(3)], axis=1)
t = np.linspace(0, 1, y1 - y0)[:, None, None]
ground = soft(top)[None] * (1 - t) + soft(bottom)[None] * t
above = src[y0 - 8 - (y1 - y0):y0 - 8, x0:x1]
blur = np.stack([soft(r) for r in above])
new = np.clip(ground + (above - blur), 0, 255)
edge = np.clip((x1 - 1 - np.arange(x0, x1)) / 38, 0, 1)[None, :, None]   # runs out softly after the old full stop
img[y0:y1, x0:x1] = new * edge + src[y0:y1, x0:x1] * (1 - edge)

# 2. The letters, laid on as light (they stand on the same near-black ground everywhere).
def lay(patch, x, y=441):
    h, w = patch.shape[:2]
    p = np.where(patch.min(axis=2, keepdims=True) > 45, patch, 0)
    img[y:y + h, x:x + w] = np.maximum(img[y:y + h, x:x + w], p)
A, Y, STOP = src[441:534, 706:755], src[441:534, 1034:1076], src[441:534, 838:854].copy()
k = 70 / 68   # the sister's capitals are 68 high, these 70
d = cad.crop((1254, 464 - 8, 1298, 531 + 9)).resize((round(44 * k), round(84 * k)), Image.LANCZOS)
D = np.asarray(d).astype(np.float32)
lay(A, 852); lay(D, 921, 452 - round(8 * k)); lay(A, 964); lay(Y, 1004); lay(STOP, 1041)

Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(out, optimize=True)
