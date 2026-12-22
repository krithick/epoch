# Prepares the photographed surfaces of the map. Sources, all CC0: Poly Haven (forrest_ground_01, brown_mud_leaves_01, castle_wall_slates, mossy_rock,
# jolcham_oak_bark_01, belfast_sunset_puresky) and ambientCG (LeafSet016). Usage: python textures.py folder-with-the-downloads assets/tex
import sys, math, random, numpy as np
from PIL import Image, ImageFilter
SRC, OUT = sys.argv[1], sys.argv[2]; random.seed(5)
def save(im, name, q=78): im.save(f'{OUT}/{name}.webp', quality=q, method=6)
def tone(im, sat=1., gain=1., gamma=1., tint=(1, 1, 1)): a = np.asarray(im.convert('RGB')).astype(float) / 255; l = a.mean(2, keepdims=True); a = (l + (a - l) * sat) ** gamma * gain * np.array(tint); return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
for src, name, size, kw in (('forrest_ground_01', 'grass', 768, dict(sat=.95, gain=.92, gamma=1.18, tint=(1., 1.02, .86))), ('brown_mud_leaves_01', 'mud', 768, dict(sat=.62, gain=.86, gamma=1.1)), ('castle_wall_slates', 'wall', 768, dict(sat=.72, gain=.92, gamma=1.12)), ('mossy_rock', 'rock', 512, dict(sat=.8, gain=.95)), ('jolcham_oak_bark_01', 'bark', 512, dict(sat=.7, gain=1.05))):
    save(tone(Image.open(f'{SRC}/{src}_diff.jpg').resize((size, size), Image.LANCZOS), **kw), name, 76); save(Image.open(f'{SRC}/{src}_nor_gl.jpg').convert('RGB').resize((512, 512), Image.LANCZOS), name + '_n', 72)
# twigs: real oak leaves laid out along little branches, four different ones on a sheet
L, A = Image.open(f'{SRC}/LeafSet016/LeafSet016_1K-JPG_Color.jpg').convert('RGB'), Image.open(f'{SRC}/LeafSet016/LeafSet016_1K-JPG_Opacity.jpg').convert('L'); leaves = []
for r in range(2):
    for c in range(3):
        bx = (10 + c * 332, 10 + r * 520, 340 + c * 332, 500 + r * 520); im = L.crop(bx).convert('RGBA'); im.putalpha(A.crop(bx).point(lambda v: 255 if v > 110 else 0)); b = im.getchannel('A').filter(ImageFilter.MinFilter(3)).getbbox(); leaves.append(im.crop(b))
S = 512; sheet = Image.new('RGBA', (S * 2, S * 2))
from PIL import ImageDraw
for k in range(4):
    t = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(t); tips = []
    def grow(x, y, a, l, w, depth):
        x2, y2 = x + math.cos(a) * l, y - math.sin(a) * l; d.line((x, y, x2, y2), fill=(74, 60, 44, 255), width=max(2, int(w)))
        n = 7 if depth else 6
        for i in range(n): u = (i + 1) / n; tips.append((x + (x2 - x) * u, y + (y2 - y) * u, a + random.choice((-1, 1)) * random.uniform(.5, 1.25)))
        if depth: [grow(x + (x2 - x) * u, y + (y2 - y) * u, a + s * random.uniform(.45, .85), l * random.uniform(.55, .72), w * .6, depth - 1) for u, s in ((.35, -1), (.6, 1), (.8, -1), (1., random.uniform(-.4, .4)))]
    grow(S / 2, S * .95, math.pi / 2 + random.uniform(-.12, .12), S * .37, 8, 3); random.shuffle(tips)
    for i, (x, y, a) in enumerate(tips):
        lf = random.choice(leaves); h = random.uniform(40, 62); lf = lf.resize((max(1, int(lf.width * h / lf.height)), int(h)), Image.LANCZOS); depth = i / len(tips); g = .42 + .62 * depth; q = np.asarray(lf).astype(float); warm = random.random(); m = np.array([1.0 + .34 * (warm > .72) + .1 * warm, 1.0, .72 - .3 * (warm > .72)]) * g; q[..., :3] = np.clip(q[..., :3] * m, 0, 255); lf = Image.fromarray(q.astype(np.uint8)).rotate(math.degrees(a) - 90, expand=True, resample=Image.BICUBIC); cx, cy = x + math.cos(a) * h * .5, y - math.sin(a) * h * .5; t.alpha_composite(lf, (int(max(0, min(S - lf.width, cx - lf.width / 2))), int(max(0, min(S - lf.height, cy - lf.height / 2)))))
    sheet.paste(t, ((k % 2) * S, (k // 2) * S))
a = np.asarray(sheet).copy(); al = a[..., 3]; rgb = a[..., :3].astype(float); mask = (al > 128).astype(float); sm = Image.fromarray((mask * 255).astype(np.uint8)); bl = [np.asarray(Image.fromarray((rgb[..., c] * mask).astype(np.uint8)).filter(ImageFilter.GaussianBlur(10))).astype(float) for c in range(3)]; w = np.asarray(sm.filter(ImageFilter.GaussianBlur(10))).astype(float) / 255
for c in range(3): f = np.where(w > .01, bl[c] / np.maximum(w, .01), rgb[mask > 0][:, c].mean()); a[..., c] = np.where(mask > 0, rgb[..., c], np.clip(f, 0, 255))      # colour runs on under the clear parts, so edges stay green from afar
Image.fromarray(a).save(f'{OUT}/leaves.webp', quality=80, method=6, exact=True)
# the sky above the horizon, dawn low on one side
sys.path.insert(0, SRC); from hdr import read
h = read(f'{SRC}/sky2k.hdr'); H = h.shape[0]; top = h[:H // 2 + 24]; k = .62 / np.median(top); v = 1 - np.exp(-top * k); save(Image.fromarray((np.clip(v, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)), 'sky', 82); lum = h.mean(2); s = np.unravel_index(lum.argmax(), lum.shape); print('sky', top.shape, 'sun at u=%.3f v=%.3f' % (s[1] / h.shape[1], s[0] / H))
import os; print({f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in sorted(os.listdir(OUT))})
