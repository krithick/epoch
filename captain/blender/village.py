# The buildings of the valley: camp, village, watchtower and castle. Like the other scenery they carry colour and soft shadow in their vertices.
# Usage: python village.py outdir      (SHOT=1 also draws a picture of them all)
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import numpy as np
os.environ.setdefault('PART', 'none')
import props
from props import WOOD, stone, ragged, vcol, only, barrel
R = random.Random(21)
DAUB = lambda: mat('daub', (.50, .43, .32), .96, 0, 'plain', (.34, .28, .20)); BEAM = lambda: mat('beam', (.115, .075, .045), .9, 0, 'wood', (.06, .040, .025)); THATCH = lambda: mat('thatch', (.33, .265, .135), .98, 0, 'hair', (.17, .13, .065)); CHAR = lambda: mat('char', (.030, .026, .024), .98, 0, 'wood', (.015, .013, .012)); PLANK = lambda: mat('planks', (.23, .155, .09), .9, 0, 'wood', (.10, .065, .038)); MAS = lambda: mat('masonry', (.8, .8, .8), .95, 0, 'plain', (.8, .8, .8)); VOID = lambda: mat('void', (.008, .008, .009), 1, 0, 'plain'); CLOTH = lambda n, c: mat('canvas' + n, c, .96, 0, 'cloth', tuple(x * .7 for x in c)); ROPE = lambda: mat('rope', (.30, .24, .15), .95, 0, 'cloth')
def bx(c, s, m, rot=None, d=0, bev=.012): o = box('b', (0, 0, 0), s, bevel=bev, seg=1); o.data.transform(Matrix.Translation(V(c)) @ (rot or Matrix.Identity(4))); d and dense(o, d); return paint(o, m)
def bar(a, b, r, m, n=6): return paint(loft('bar', [(a, r, r), (tuple((x + y) / 2 for x, y in zip(a, b)), r * .97, r * .97), (b, r * .92, r * .92)], n), m)
RX = lambda a: Matrix.Rotation(a, 4, 'X'); RY = lambda a: Matrix.Rotation(a, 4, 'Y'); RZ = lambda a: Matrix.Rotation(a, 4, 'Z')
def slope(L, W, pitch, side, z, m, thick=.30, seed=0):
    """one side of a thatched roof, heavy and uneven, thicker at the eaves"""
    nx, ny = 18, 7; vs, fs = [], []
    for k in (0, 1):
        for j in range(ny + 1):
            for i in range(nx + 1):
                u, v = i / nx, j / ny; x = (u - .5) * L; d = v * W; t = thick * (.75 + .45 * v) * (1 - k); n = .05 * noise.noise(V((x * 1.4, d * 1.6, seed))) + .025 * noise.noise(V((x * 6, d * 3, seed + 5))); y = side * (d * math.cos(pitch) + (t + n) * math.sin(pitch)); h = z - d * math.sin(pitch) + (t + n) * math.cos(pitch); vs.append((x * (1 + .03 * v), y, h - (.05 * abs(noise.noise(V((x * 3, seed, 1)))) if j == ny else 0)))
    N = (nx + 1) * (ny + 1); q = lambda j, i, k: k * N + j * (nx + 1) + i
    for k in (0, 1):
        for j in range(ny):
            for i in range(nx): f = (q(j, i, k), q(j, i + 1, k), q(j + 1, i + 1, k), q(j + 1, i, k)); fs.append(f if (k == 0) == (side < 0) else f[::-1])
    for i in range(nx): fs.append((q(ny, i, 0), q(ny, i + 1, 0), q(ny, i + 1, 1), q(ny, i, 1)))
    for j in range(ny): fs += [(q(j, 0, 0), q(j + 1, 0, 0), q(j + 1, 0, 1), q(j, 0, 1)), (q(j, nx, 0), q(j + 1, nx, 0), q(j + 1, nx, 1), q(j, nx, 1))]
    return paint(mesh('thatch', vs, fs), m)
def cottage(L=6.4, W=4.6, H=2.35, burnt=False):
    p = []; pitch = .84; ridge = H + W / 2 * math.tan(pitch); bm_ = CHAR() if burnt else BEAM(); da = mat('sooty', (.13, .115, .10), .97, 0, 'plain', (.04, .036, .033)) if burnt else DAUB(); xs = np.linspace(-L / 2, L / 2, 5); ys = np.linspace(-W / 2, W / 2, 4)
    p += [paint(o, stone((.30, .285, .26), 3)) for s in (1, -1) for o in [box('f', (0, s * W / 2, .05), (L + .3, .36, .5), bevel=.04)]] + [paint(box('f', (s * L / 2, 0, .05), (.36, W + .3, .5), bevel=.04), stone((.30, .285, .26), 3)) for s in (1, -1)]
    def panel(a, b, door=False, win=False):
        (x0, y0), (x1, y1) = a, b; ln = math.hypot(x1 - x0, y1 - y0); mid = ((x0 + x1) / 2, (y0 + y1) / 2); r = RZ(math.atan2(y1 - y0, x1 - x0)); h = H * (R.uniform(.25, .95) if burnt else 1)
        if door: p.append(bx((mid[0], mid[1], .98), (ln * .62, .07, 1.75), CHAR() if burnt else PLANK(), r, 1)); p.append(bx((mid[0], mid[1], (1.9 + H) / 2), (ln, .15, H - 1.86), da, r, 1)) if not burnt else None; [p.append(bx((mid[0] + s * ln * .40 * math.cos(math.atan2(y1 - y0, x1 - x0)), mid[1] + s * ln * .40 * math.sin(math.atan2(y1 - y0, x1 - x0)), .98), (ln * .16, .15, 1.75), da, r, 1)) for s in (1, -1)]; return
        o = bx((mid[0], mid[1], .25 + (h - .25) / 2), (ln, .15, h - .25), da, r, 2 if burnt else 1, .006)
        if burnt:
            for v in o.data.vertices: v.co.z += (.35 * noise.noise(V((v.co.x * 1.7, v.co.y * 1.7, 3))) if v.co.z > h - .12 else 0)
        p.append(o)
        if win and not burnt: p.append(bx((mid[0], mid[1], 1.45), (.72, .19, .74), VOID(), r)); [p.append(bx((mid[0] + math.cos(math.atan2(y1 - y0, x1 - x0)) * s * .56, mid[1] + math.sin(math.atan2(y1 - y0, x1 - x0)) * s * .56, 1.45), (.36, .24, .80), PLANK(), r)) for s in (1, -1)]
    for i in range(4): panel((xs[i], -W / 2), (xs[i + 1], -W / 2), door=i == 1, win=i == 2); panel((xs[i], W / 2), (xs[i + 1], W / 2), win=i in (0, 2))
    for j in range(3): panel((-L / 2, ys[j]), (-L / 2, ys[j + 1]), win=j == 1); panel((L / 2, ys[j]), (L / 2, ys[j + 1]))
    for x in xs: p += [bx((x, s * W / 2, H / 2 * (k := (R.uniform(.5, 1) if burnt else 1))), (.17, .21, H * k), bm_) for s in (1, -1)]
    for y in ys[1:-1]: p += [bx((s * L / 2, y, H / 2), (.21, .16, H), bm_) for s in (1, -1)]
    if not burnt or True: p += [bx((0, s * W / 2, H), (L + .2, .22, .18), bm_) for s in ((1, -1) if not burnt else (1,))] + [bx((s * L / 2, 0, H), (.2, W + .1, .18), bm_) for s in (1, -1)]
    if not burnt:
        for s in (1, -1): p += [bar((xs[0], s * (W / 2 + .03), .4), (xs[1], s * (W / 2 + .03), H - .1), .065, bm_, 4), bar((xs[4], s * (W / 2 + .03), .4), (xs[3], s * (W / 2 + .03), H - .1), .065, bm_, 4)]
        for s in (1, -1): g = mesh('gable', [(s * L / 2, -W / 2, H), (s * L / 2, W / 2, H), (s * L / 2, 0, ridge), (s * (L / 2 - .12), -W / 2, H), (s * (L / 2 - .12), W / 2, H), (s * (L / 2 - .12), 0, ridge)], [(0, 1, 2), (5, 4, 3), (0, 2, 5, 3), (1, 4, 5, 2)]); dense(g, 2); p += [paint(g, da), bar((s * (L / 2 + .02), 0, H), (s * (L / 2 + .02), 0, ridge - .1), .08, bm_, 4), bar((s * (L / 2 + .02), -W / 2 + .1, H + .1), (s * (L / 2 + .02), 0, ridge - .5), .06, bm_, 4), bar((s * (L / 2 + .02), W / 2 - .1, H + .1), (s * (L / 2 + .02), 0, ridge - .5), .06, bm_, 4)]
        ln = (W / 2 + .62) / math.cos(pitch); T = THATCH(); p += [slope(L + 1.1, ln, pitch, s, ridge + .02, T, seed=s * 3 + L) for s in (1, -1)]; rd = loft('ridge', [((x, 0, ridge + .30 + .03 * math.sin(x * 5)), .20, .20) for x in np.linspace(-L / 2 - .6, L / 2 + .6, 12)], 8); rumple(rd, .05, (4, 9, 9), seed=2); p.append(paint(rd, mat('thatch2', (.24, .185, .09), .98, 0, 'hair', (.12, .09, .045))))
        p += [bx((L * .27, .5, ridge + .35), (.72, .62, 1.7), stone((.30, .285, .26), 4), None, 1, .05)]
    else:
        for x in np.linspace(-L / 2 + .2, L / 2 - .2, 6):
            for s in (1, -1):
                if R.random() < .72: k = R.uniform(.55, 1); p.append(bar((x + R.uniform(-.1, .1), s * W / 2, H - .05), (x + R.uniform(-.3, .3), s * W / 2 * (1 - k), H - .05 + (ridge - H) * k), .06, CHAR(), 5))
        p += [bar((-L / 2, .05, ridge - .15), (L * .12, -.05, ridge - .55), .08, CHAR(), 5), bar((-.8, -W / 2 - .3, .1), (1.9, .7, 1.7), .08, CHAR(), 5), bar((1.2, -1.2, .1), (2.9, 1.4, .35), .08, CHAR(), 5), bar((-2.3, .9, .12), (-.2, -.8, .3), .07, CHAR(), 5), bx((L * .27, .5, 1.9), (.72, .62, 3.8), stone((.16, .15, .14), 5), None, 2, .05)]
        o = ball('ash', (0, 0, .02), (L * .42, W * .40, .30), 18, 8); rumple(o, .14, (2, 2, 2), seed=4); p.append(paint(o, mat('ash', (.07, .065, .06), .99, 0, 'plain', (.03, .028, .027))))
    return p
def tent(L=3.4, W=2.7, H=2.05):
    c = CLOTH('a', (.47, .42, .31)); p = []
    for s in (1, -1):
        vs, fs = [], []; nx, ny = 14, 9
        for j in range(ny + 1):
            for i in range(nx + 1): u, v = i / nx, j / ny; x = (u - .5) * L; sag = .10 * math.sin(v * math.pi) + .05 * math.sin(u * math.pi * 3) * v; vs.append((x * (1 + .05 * v), s * (v * W / 2 - sag * .5), H * (1 - v) - .06 * math.sin(u * math.pi) * (1 - v) - sag * .35))
        for j in range(ny):
            for i in range(nx): a = j * (nx + 1) + i; f = (a, a + 1, a + nx + 2, a + nx + 1); fs.append(f if s < 0 else f[::-1])
        o = mesh('cloth', vs, fs); solid(o, .02, 0); p.append(paint(o, c))
    b = mesh('back', [(L / 2, -W / 2 * 1.02, 0), (L / 2, W / 2 * 1.02, 0), (L / 2 - .02, 0, H - .05)], [(0, 1, 2)]); dense(b, 3); p.append(paint(b, c)); flap = mesh('flap', [(-L / 2, -W / 2, 0), (-L / 2 - .25, -.55, 0), (-L / 2, -.02, H - .05)], [(0, 1, 2)]); dense(flap, 3); p.append(paint(flap, c))
    p += [bar((x, 0, 0), (x, 0, H + .12), .035, WOOD()) for x in (-L / 2, L / 2)] + [bar((-L / 2 - .1, 0, H), (L / 2 + .1, 0, H), .03, WOOD())] + [bar((x * L / 2, s * W / 2 * .9, .35), (x * (L / 2 + .3), s * (W / 2 + .75), 0), .008, ROPE(), 3) for x in (1, -1) for s in (1, -1)]
    for k in range(3): o = ball('roll', (.6 - k * .7, .35 * (-1) ** k, .10), (.55, .20, .11), 12, 8); rumple(o, .03, (6, 6, 6), seed=k); p.append(paint(o, CLOTH('b', (.24, .13, .08))))
    return p
def pavilion(r=2.3, H=2.0, top=1.75, a=(.30, .025, .022), b=(.52, .47, .36)):
    n = 40; p = []; A, B = CLOTH('r%d' % (a[0] * 1000), a), CLOTH('w%d' % (b[0] * 1000), b)
    for g in range(10):
        vs, fs = [], []; m = 4; prof = [(r * 1.00, 0), (r * .985, H * .5), (r * .97, H), (r * 1.06, H - .20), (r * 1.05, H + .03), (r * .72, H + top * .30), (r * .40, H + top * .60), (r * .14, H + top * .90), (.02, H + top)]
        for q, z in prof:
            for i in range(m + 1): t = (g + i / m) * 2 * math.pi / 10; sc = 1 - .025 * math.sin(i / m * math.pi) * (z > H); vs.append((math.cos(t) * q * sc, math.sin(t) * q * sc, z))
        for j in range(len(prof) - 1):
            if g == 7 and j < 2: continue                                                              # the way in
            for i in range(m): k = j * (m + 1) + i; fs.append((k, k + 1, k + m + 2, k + m + 1))
        o = mesh('gore', vs, fs); dense(o, 1); solid(o, .015, 0); p.append(paint(o, A if g % 2 else B))
    return p + [bar((0, 0, 0), (0, 0, H + top + .5), .05, WOOD()), bar((-.5, .8, 0), (.7, .8, 0), .02, WOOD())] + [bx((.2, .9, .72), (1.5, .8, .07), PLANK(), RZ(.2), 1)] + [bx((.2 + x, .9 + y, .36), (.08, .08, .7), PLANK(), RZ(.2)) for x in (-.6, .6) for y in (-.3, .3)]
def palisade(L=4.0, H=2.7):
    p = []; n = int(L / .27)
    for k in range(n): x = -L / 2 + (k + .5) * L / n; h = H + R.uniform(-.18, .18); r = R.uniform(.115, .145); p.append(paint(loft('log', [((x, 0, -.5), r, r), ((x + R.uniform(-.02, .02), R.uniform(-.02, .02), h * .5), r, r), ((x, R.uniform(-.03, .03), h - .32), r * .95, r * .95), ((x, 0, h), .02, .02)], 7), BEAM()))
    return p + [bar((-L / 2, .17, z), (L / 2, .17, z), .055, WOOD(), 5) for z in (.9, 1.9)]
def wgate(W=3.6, H=3.3):
    p = [bar((s * W / 2, 0, -.6), (s * W / 2, 0, H + .5), .20, BEAM(), 9) for s in (1, -1)] + [bar((-W / 2 - .5, 0, H), (W / 2 + .5, 0, H), .16, BEAM(), 8), bar((-W / 2, 0, H - .9), (-W / 2 + .9, 0, H - .05), .08, BEAM(), 5), bar((W / 2, 0, H - .9), (W / 2 - .9, 0, H - .05), .08, BEAM(), 5)]
    for s in (1, -1): a = s * 1.15; r = RZ(a if s > 0 else a); c = V((s * W / 2, 0, 0)) + (RZ(-s * 1.25) @ V((-s * .82, 0, 1.32))); p.append(bx(tuple(c), (1.6, .09, 2.45), PLANK(), RZ(-s * 1.25), 1)); p += [bx((c.x, c.y, z), (1.6, .15, .16), BEAM(), RZ(-s * 1.25)) for z in (.55, 2.1)]
    return p
def watchtower(H=5.4, w=1.7):
    p = []; B = BEAM(); P = PLANK()
    for x in (1, -1):
        for y in (1, -1): p.append(bar((x * (w + .45), y * (w + .45), -.6), (x * w, y * w, H + 2.3), .13, B, 7))
    for z0, z1 in ((.3, 2.7), (2.7, 5.1)):
        k0, k1 = w + .45 * (1 - z0 / H), w + .45 * (1 - z1 / H)
        for s in (1, -1): p += [bar((-k0, s * k0, z0), (k1, s * k1, z1), .06, B, 5), bar((k0, s * k0, z0), (-k1, s * k1, z1), .06, B, 5), bar((s * k0, -k0, z0), (s * k1, k1, z1), .06, B, 5)]
        p += [bar((-k1, s * k1, z1), (k1, s * k1, z1), .08, B, 5) for s in (1, -1)] + [bar((s * k1, -k1, z1), (s * k1, k1, z1), .08, B, 5) for s in (1, -1)]
    p += [bx((0, -w - .2 + (i + .5) * (2 * w + .4) / 12, H), (2 * w + .5, .29, .07), P) for i in range(12)]
    for s in (1, -1): p += [bx((0, s * (w + .15), H + .55), (2 * w + .4, .06, .85), P, None, 1), bx((s * (w + .15), 0, H + .55), (.06, 2 * w + .4, .85), P, None, 1)]
    T = THATCH(); ln = (w + .8) / math.cos(.6); p += [slope(2 * w + 1.4, ln, .6, s, H + 3.45, T, .22, seed=s * 7) for s in (1, -1)]; p += [bar((s * .28, -w - 1.35, 0), (s * .28, -w - .2, H + .4), .045, WOOD(), 5) for s in (1, -1)] + [bar((-.28, -w - 1.35 + 1.15 * u, H * u), (.28, -w - 1.35 + 1.15 * u, H * u), .028, WOOD(), 4) for u in np.linspace(.06, .96, 13)]; return p
def kwall(L=8., T=1.5, H=4.6): return [ragged('kw', [(-L / 2, L / 2, -1.2, H)] + [(x, x + .85, H, H + .75) for x in np.arange(-L / 2 + .05, L / 2 - .5, 1.6)], T, .115, .035, 1900)]
def ktower(r=2.7, H=7.6):
    prof = [(r * 1.16, -1.2), (r * 1.12, .3), (r * 1.02, 1.3), (r, 2.6), (r, 4.6), (r * .99, H - .7), (r * 1.13, H - .1), (r * 1.13, H + .55), (r * .90, H + .55), (r * .90, H - .2), (.02, H - .2)]; o = loft('kt', [((0, 0, z), a, a, (0, 0, 1)) for a, z in prof], 30, False); dense(o, 1); 
    for v in o.data.vertices: a = math.atan2(v.co.y, v.co.x); k = 1 + .018 * noise.noise(V((v.co.x * 2.4, v.co.y * 2.4, v.co.z * 2.4))); v.co.x *= k; v.co.y *= k
    smooth(o); e = o.modifiers.new('e', 'EDGE_SPLIT'); e.split_angle = .7; apply(o); p = [paint(o, MAS())]
    for k in range(9): a = k * 2 * math.pi / 9; m = box('m', (0, 0, 0), (.62, 1.0, .80), bevel=.04); m.data.transform(RZ(a) @ Matrix.Translation(V((r * 1.02, 0, H + .92)))); p.append(paint(m, MAS()))
    return p
def ktower_dark(r=2.7, H=7.6): return [bx((math.cos(a) * r * .97, math.sin(a) * r * .97, z), (.34, .13, .95), VOID(), RZ(a)) for a, z in ((-1.57, 3.6), (-1.0, 5.4), (-2.2, 5.4), (0, 4.6), (3.14, 4.6), (1.57, 4.4))]
def kgate(W=3.6, H=6.6, D=3.2):
    side = 2.6; cells = [(-W / 2 - side, -W / 2, -1.2, H + .8), (W / 2, W / 2 + side, -1.2, H + .8)]; n = 12
    for i in range(n): x0, x1 = -W / 2 + W * i / n, -W / 2 + W * (i + 1) / n; c = (x0 + x1) / 2 / (W / 2); cells.append((x0, x1, 2.2 + 1.35 * math.sqrt(max(0, 1 - abs(c) ** 1.5)), H))
    for x in np.arange(-W / 2 - side + .05, W / 2 + side - .4, 1.35): cells.append((x, x + .75, (H + .8 if abs(x + .37) > W / 2 else H), (H + .8 if abs(x + .37) > W / 2 else H) + .75))
    return [ragged('kg', cells, D, .13, .035, 3600)]
def portcullis(W=3.6, H=3.6): return [bx((x, 0, H / 2), (.10, .10, H), CHAR()) for x in np.linspace(-W / 2 + .15, W / 2 - .15, 9)] + [bx((0, 0, z), (W, .12, .10), CHAR()) for z in np.arange(.4, H, .62)]
def keep(W=11., D=9., H=12.):
    cells = [(-W / 2, W / 2, -1.2, H)] + [(x, x + 1.0, H, H + .9) for x in np.arange(-W / 2 + .05, W / 2 - .6, 1.95)]; o = ragged('ke', cells, D, .20, .05, 5200); p = [o]
    for x in (1, -1):
        for y in (1, -1): t = loft('tu', [((x * W / 2, y * D / 2, z), a, a, (0, 0, 1)) for a, z in ((1.5, -1.2), (1.45, .4), (1.32, 1.4), (1.30, H + 1.2), (1.48, H + 1.6), (1.48, H + 2.4), (1.1, H + 2.4), (1.1, H + 1.7), (.02, H + 1.7))], 20, False); dense(t, 1); smooth(t); e = t.modifiers.new('e', 'EDGE_SPLIT'); e.split_angle = .7; apply(t); p.append(paint(t, MAS()))
    return p
def keep_dark(W=11., D=9., H=12.):
    p = [bx((0, -D / 2 - .02, 1.5), (2.1, .3, 3.0), CHAR(), None, 1)] + [bx((x, -D / 2, z), (.7, .22, 1.7), VOID()) for x in (-3.2, 0, 3.2) for z in (5.6, 9.2)] + [bx((s * W / 2, y, z), (.22, .7, 1.7), VOID()) for s in (1, -1) for y in (-2, 2) for z in (5.6, 9.2)]
    return p + [bx((0, -D / 2 - 1.1 - k * .34, .55 - k * .28), (3.2 + k * .5, .8, .30), stone((.34, .32, .29), 6)) for k in range(3)]
def fence(L=3.2): return [bar((x, 0, -.4), (x + R.uniform(-.04, .04), R.uniform(-.04, .04), 1.1), .055, WOOD(), 6) for x in (-L / 2, 0, L / 2)] + [bar((-L / 2 - .1, .04, z + R.uniform(-.05, .05)), (L / 2 + .1, .04, z + R.uniform(-.05, .05)), .042, WOOD(), 5) for z in (.42, .85)]
def hay():
    o = loft('hay', [((0, 0, 0), 1.35, 1.35, (0, 0, 1)), ((0, 0, .5), 1.5, 1.5, (0, 0, 1)), ((0, 0, 1.2), 1.32, 1.32, (0, 0, 1)), ((0, 0, 1.9), .78, .78, (0, 0, 1)), ((0, 0, 2.35), .16, .16, (0, 0, 1))], 26); dense(o, 1); rumple(o, .12, (3, 3, 2), seed=6); return [paint(o, mat('hay', (.42, .33, .14), .99, 0, 'hair', (.24, .18, .07))), bar((0, 0, 0), (0, 0, 2.8), .04, WOOD(), 5)]
def crate(): return [bx((0, 0, .36), (.80, .60, .70), PLANK(), None, 1)] + [bx((s * .38, 0, .36), (.07, .64, .74), WOOD()) for s in (1, -1)] + [bx((0, 0, z), (.84, .65, .07), WOOD()) for z in (.04, .69)]
def well():
    p = [paint(o, stone((.34, .325, .30), 8)) for k in range(12) for z in (.14, .42, .70) for o in [box('s', (0, 0, 0), (.30, .50, .27), bevel=.03)] if o.data.transform(RZ((k + (.5 if z == .42 else 0)) * math.pi / 6) @ Matrix.Translation(V((.86, 0, z)))) is None]; p += [paint(loft('hole', [((0, 0, .1), .74, .74, (0, 0, 1)), ((0, 0, .12), .70, .70, (0, 0, 1))], 16), VOID())]
    T = THATCH(); return p + [bar((s * .95, 0, 0), (s * .95, 0, 2.2), .07, WOOD(), 6) for s in (1, -1)] + [bar((-1.05, 0, 1.65), (1.05, 0, 1.65), .06, WOOD(), 6), bar((0, 0, 1.65), (0, 0, .7), .012, ROPE(), 4)] + [slope(2.5, .95, .7, s, 2.72, T, .12, seed=s) for s in (1, -1)]
def rack(): return [bar((s * .8, .0, 0), (s * .8, 0, 1.25), .045, WOOD(), 6) for s in (1, -1)] + [bar((-.9, 0, z), (.9, 0, z), .035, WOOD(), 5) for z in (.45, 1.15)] + [bar((x, -.22, 0), (x + .03, .06, 2.1), .017, PLANK(), 5) for x in (-.55, -.2, .15)] + [paint(loft('tip', [((x + .03, .06, 2.08), .024, .008), ((x + .034, .068, 2.24), .03, .008), ((x + .038, .08, 2.42), .002, .002)], 6), STEEL()) for x in (-.55, -.2, .15)] + [bx((.52, -.06, .72), (.055, .012, 1.0), STEEL(), RX(-.12)), bx((.52, .01, 1.24), (.24, .03, .04), DARK(), RX(-.12)), paint(ball('helm', (-.05, .0, 1.30), (.13, .15, .14), 14, 8), STEEL())]
def anvil(): return [paint(loft('stump', [((0, 0, 0), .33, .33), ((0, 0, .55), .28, .28)], 12), WOOD()), bx((0, 0, .70), (.20, .16, .22), DARK()), bx((0, 0, .86), (.62, .20, .14), DARK(), None, 1), paint(loft('horn', [((.30, 0, .86), .07, .07), ((.62, 0, .89), .012, .012)], 8), DARK()), bar((-.2, .05, .95), (.25, -.12, .97), .018, WOOD(), 5), bx((.27, -.13, .98), (.09, .16, .08), DARK(), RZ(-.36))]
def sign(): return [bar((0, 0, -.5), (.03, 0, 2.3), .06, WOOD(), 7), bx((.42, 0, 1.95), (.95, .05, .24), PLANK(), RY(.05)), bx((-.38, 0, 1.60), (.85, .05, .22), PLANK(), RY(-.06))]
def cage(w=2.6, H=2.1):
    p = [bar((x, y, -.3), (x, y, H + .1), .07, BEAM(), 6) for x in (-w / 2, w / 2) for y in (-w / 2, w / 2)] + [bar(a, b, .05, BEAM(), 5) for z in (.12, H) for a, b in (((-w / 2, -w / 2, z), (w / 2, -w / 2, z)), ((-w / 2, w / 2, z), (w / 2, w / 2, z)), ((-w / 2, -w / 2, z), (-w / 2, w / 2, z)), ((w / 2, -w / 2, z), (w / 2, w / 2, z)))]
    for k in np.linspace(-w / 2 + .3, w / 2 - .3, 8): p += [bar((k, s * w / 2, .1), (k, s * w / 2, H), .032, WOOD(), 5) for s in (1, -1)] + [bar((s * w / 2, k, .1), (s * w / 2, k, H), .032, WOOD(), 5) for s in (1, -1)] + [bar((k, -w / 2, H), (k, w / 2, H), .032, WOOD(), 5)]
    return p
def logs(): return [bar((-1.1 + R.uniform(-.08, .08), y, z), (1.1 + R.uniform(-.08, .08), y, z), .15, BEAM(), 8) for y, z in ((-.34, .15), (0, .15), (.34, .15), (-.17, .42), (.17, .42), (0, .69))]
JOBS = [('cottage', cottage), ('burnt', lambda: cottage(burnt=True)), ('tent', tent), ('pavilion', pavilion), ('pavilionb', lambda: pavilion(2.5, 2.1, 1.9, (.025, .065, .11), (.55, .42, .14))), ('palisade', palisade), ('wgate', wgate), ('watch', watchtower), ('kwall', kwall), ('ktower', ktower), ('ktdark', ktower_dark), ('kgate', kgate), ('port', portcullis), ('keep', keep), ('kpdark', keep_dark), ('fence', fence), ('hay', hay), ('crate', crate), ('well', well), ('rack', rack), ('anvil', anvil), ('sign', sign), ('cage', cage), ('logs', logs)]
if __name__ == '__main__':
    clear(); done = []
    for n, f in JOBS: ps = f(); o = join(n, *ps) if len(ps) > 1 else ps[0]; o.name = n; done.append(only([o], lambda: vcol(o)))
    for q in done: q.hide_set(False); q.hide_render = False
    keep_ = set(done); [bpy.data.objects.remove(q) for q in list(bpy.data.objects) if q not in keep_]; export('buildings')
    if os.environ.get('SHOT'):
        for i, q in enumerate(done): q.location = ((i % 8 - 3.5) * 12, (i // 8) * 15, 0)
        shot('buildings', (10, -46, 34), (0, 13, 0), (1600, 1000), 34)
