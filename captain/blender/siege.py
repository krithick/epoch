# What a siege needs: the wall that can be walked on, with its gallery and stair, the ram, a ladder, and the doors of the gate, whole and splintered.
# Usage: python siege.py outdir      (SHOT=1 also draws a picture)          x runs along the wall, -y is into the castle, z up; numbers as in src/sim/map.ts
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from village import *
IRON = lambda: mat('iron', (.055, .053, .052), .72, 0, 'leather', (.03, .028, .026)); HIDE = lambda: mat('hide', (.155, .095, .055), .95, 0, 'leather', (.07, .045, .028)); PALE = lambda: mat('split', (.40, .29, .165), .95, 0, 'wood', (.24, .16, .085)); NEW = lambda: mat('newwood', (.29, .205, .12), .9, 0, 'wood', (.15, .10, .055))
R2 = random.Random(77)
LW, H = 13.5, 4.3
def kwalk():
    a, b = -LW / 2, LW / 2; base = ragged('kw', [(a - .3, b + .3, -1.4, H)], 1.5, .13, .035, 1500); top = [(a - .3, b + .3, H - .25, H + .45)] + [(x, x + .85, H + .3, H + 1.2) for x in np.arange(a + .4, b - .3, 1.6)]
    p = ragged('kp', top, .5, .085, .028, 2600); p.data.transform(Matrix.Translation(V((0, .5, 0)))); return [base, p]
def kdeck(sx):
    """boards, posts, the planked face over the yard, a rail, and the stair at sx"""
    P, B, W = PLANK(), BEAM(), WOOD(); a, b = -LW / 2, LW / 2; y1 = -3.7; p = []; n = 46
    for i in range(n): x = a + (i + .5) * LW / n; p.append(bx((x, (-.72 + y1) / 2, H - .045 + R2.uniform(-.012, .012)), (LW / n - .012, abs(y1) - .70 + R2.uniform(-.03, .05), .07), P, RZ(R2.uniform(-.006, .006)), 1))
    for y in (-1.1, -2.3, -3.5): p.append(bx((0, y, H - .17), (LW, .16, .18), B))
    for x in np.linspace(a + .15, b - .15, 7):
        p.append(bar((x, -3.58, -.7), (x, -3.58, H - .2), .105, B, 7)); 
        if not (sx - 1.1 < x < sx + 1.1): p.append(bar((x, -3.66, H - .1), (x, -3.66, H + 1.02), .05, W, 6))
    x = a + .12
    while x < b - .1:                                                        # upright planks of uneven length under the gallery
        w = R2.uniform(.20, .31); top = H - .28 - (R2.uniform(0, .10) if R2.random() < .8 else R2.uniform(.3, 1.3)); p.append(bx((x + w / 2, -3.60 + R2.uniform(-.012, .012), top / 2 - .25), (w - .018, .045, top + .5), P, RY(R2.uniform(-.008, .008)), 1)); x += w
    p.append(bx((0, -3.45, H / 2 - .3), (LW - .2, .03, H - .2), VOID()))
    for z in (.55, 1.0):
        for q0, q1 in ((a, sx - 1.02), (sx + 1.02, b)): p.append(bar((q0, -3.66 + R2.uniform(-.01, .01), H + z), (q1, -3.66, H + z), .038, W, 6))
    N = 15; run = 6.5
    for k in range(N): u = (k + .5) / N; z = H * (1 - (k + 1) / (N + 1)); p.append(bx((sx, y1 - u * run, z - .03), (1.92, run / N + .05, .07), P, RZ(R2.uniform(-.008, .008)), 1))
    ang = math.atan2(H, run); L = math.hypot(H, run)
    for s in (1, -1):
        p.append(bx((sx + s * .99, y1 - run / 2, H / 2 - .16), (.09, L, .30), B, RX(ang))); 
        for k in range(4): u = (k + .35) / 4; z = H * (1 - u); p.append(bar((sx + s * .99, y1 - u * run, -.4 if z > .5 else z - .3), (sx + s * .99, y1 - u * run, z + .92), .045, W, 6))
        p.append(bar((sx + s * .99, y1 + .05, H + .98), (sx + s * .99, y1 - run * .86, H * .14 + .90), .036, W, 6)); x = 0
        for k in range(22): u = (k + .5) / 22; z = H * (1 - u) - .30; z > .25 and p.append(bx((sx + s * .95, y1 - u * run, z / 2 - .1), (.03, run / 22 - .012, z + .2), P))
    return p
def ramcart():
    B, P, W, h = BEAM(), PLANK(), WOOD(), HIDE(); p = []
    for s in (1, -1):
        p += [bx((s * .98, 0, .50), (.17, 4.9, .20), B, None, 1)]
        for y in (-2.0, 0, 2.0): p += [bar((s * .98, y, .5), (s * .80, y, 1.95), .070, B, 7), bar((s * .80, y, 1.90), (0, y, 2.62), .062, B, 7)]
        p += [bar((s * .80, -2.5, 1.92), (s * .80, 2.5, 1.92), .060, B, 7), bar((s * .97, 2.0, .62), (s * .86, 1.05, 1.80), .042, W, 5), bar((s * .97, -2.0, .62), (s * .86, -1.05, 1.80), .042, W, 5)]
        pitch = math.atan2(.72, .82)
        for k in range(17): y = -2.52 + k * .315; p.append(bx((s * .66, y, 2.18), (1.62, .30, .05), P, RY(s * pitch) @ RZ(R2.uniform(-.012, .012)), 1))
        for k in range(5):                                                    # wet hides over the boards, against fire
            y = -2.05 + k * 1.02 + R2.uniform(-.06, .06); o = box('hd', (0, 0, 0), (1.55 + R2.uniform(-.1, .14), 1.10, .035), bevel=.012, seg=1); dense(o, 2)
            for v in o.data.vertices: c = v.co; k2 = noise.noise(V((c.x * 2.6 + k, c.y * 2.6, s * 3))); c.z += .035 * k2 + .05 * max(0, abs(c.y) - .4) - .08 * max(0, c.x * s - .55); c.x += .05 * noise.noise(V((c.y * 4, k, s))); c.y += .05 * noise.noise(V((c.x * 4, k + 9, s)))
            o.data.transform(Matrix.Translation(V((s * .70, y, 2.225))) @ RY(s * pitch)); smooth(o); p.append(paint(o, h))
    p += [bar((0, -2.75, 2.64), (0, 2.75, 2.64), .075, B, 8)] + [bar((-1.05, y, .46), (1.05, y, .46), .070, B, 7) for y in (-1.62, 1.62)] + [bar((-.98, y, .52), (.98, y, .52), .060, B, 6) for y in (-2.35, 2.35)]; return p
def ramwheel(r=.46):
    p = [bx((0, 0, z), (.10, .235 if abs(z) < .3 else .22, 0), PLANK()) for z in ()]; o = loft('wh', [((x, 0, 0), a, a, (1, 0, 0)) for x, a in ((-.055, r * .97), (-.05, r), (.05, r), (.055, r * .97))], 22, True); p.append(paint(o, PLANK())); p.append(paint(loft('hub', [((-.12, 0, 0), .085, .085, (1, 0, 0)), ((.12, 0, 0), .085, .085, (1, 0, 0))], 10, True), BEAM()))
    for s in (1, -1): p += [bx((s * .06, 0, 0), (.03, .10, 2 * r * .9), BEAM(), RX(a)) for a in (.3, 1.87)]
    return p + [paint(loft('ty', [((x, 0, 0), a, a, (1, 0, 0)) for x, a in ((-.052, r + .001), (-.05, r + .014), (.05, r + .014), (.052, r + .001))], 22, True), IRON())]
def ramlog(L=5.5):
    o = loft('lg', [((0, y, 0), r, r, (0, 1, 0)) for y, r in ((L / 2, .19), (L / 2 - .1, .225), (.6, .235), (-.8, .24), (-L / 2 + .55, .235))], 14, True); dense(o, 1)
    for v in o.data.vertices: k = 1 + .05 * noise.noise(V((v.co.x * 5, v.co.y * 1.4, v.co.z * 5))); v.co.x *= k; v.co.z *= k
    smooth(o); p = [paint(o, NEW())]; hd = loft('hd', [((0, y, 0), r, r, (0, 1, 0)) for y, r in ((-L / 2 + .62, .262), (-L / 2 + .60, .272), (-L / 2 + .12, .272), (-L / 2 - .10, .20), (-L / 2 - .17, .10), (-L / 2 - .18, .02))], 14, True); smooth(hd); p.append(paint(hd, IRON()))
    p += [paint(loft('bd', [((0, y + d, 0), r, r, (0, 1, 0)) for d, r in ((-.05, .235), (-.045, .258), (.045, .258), (.05, .235))], 14, True), IRON()) for y in (1.9, .2, -1.4)]
    for y in (-1.55, 1.55):                                                  # ropes up to the ridge
        for s in (1, -1): p.append(bar((s * .235, y, .02), (s * .05, y, 1.42), .020, ROPE(), 5))
        p.append(bar((-.235, y, .02), (0, y, -.262), .022, ROPE(), 5)); p.append(bar((0, y, -.262), (.235, y, .02), .022, ROPE(), 5))
    for y in (-1.9, -1.0, .75, 1.7): p.append(bar((-.62, y, .03), (.62, y, .03), .032, WOOD(), 6))    # grips for the crew
    return p
def ladder(L=5.7):
    N = NEW(); p = [bar((s * .25, 0, 0), (s * .22, 0, L), .040, N, 7) for s in (1, -1)]; return p + [bar((-.26, 0, z), (.26, 0, z), .024, N, 6) for z in np.arange(.30, L - .1, .30)] + [bar((s * .235, -.03, L - .06), (s * .235, -.20, L - .03), .022, IRON(), 5) for s in (1, -1)]
def leaf(stage):
    """one door, hinged at x = 0, 1.80 wide; the ram takes it apart from the middle"""
    P, I, S = PLANK(), IRON(), PALE(); p = []; W, HT, n = 1.80, 3.58, 7; r = random.Random(5 + stage)
    for i in range(n):
        x = (i + .5) * W / n; w = W / n - .012; near = i / (n - 1); hole = stage == 2 and near > .30 or stage == 1 and near > .80
        if not hole: p.append(bx((x, 0, HT / 2), (w, .10, HT), P, RY(r.uniform(-.004, .004) * (1 + 2 * stage)), 1)); 
        else:
            c = 1.12; o = (.26 + .62 * near) * (1 if stage == 2 else .45); lo, hi = c - o + r.uniform(-.13, .10), c + o + r.uniform(-.10, .16); lo = max(.12, lo)
            for z0, z1 in ((0, lo), (hi, HT)):
                p.append(bx((x, 0, (z0 + z1) / 2), (w, .10, z1 - z0), P, RY(r.uniform(-.02, .02)), 1)); e, d = (z1, 1) if z0 == 0 else (z0, -1)
                for k in range(4): q = x + (k - 1.5) * w / 4.2; p.append(bar((q, r.uniform(-.02, .02), e - d * .10), (q + r.uniform(-.02, .02), .05 + r.uniform(-.04, .10), e + d * r.uniform(.06, .24)), .018, S, 4))
    for z in (.45, 1.95, 3.05):
        L = W if stage < 2 or z > 1.98 or z < 1 else W * .42; p += [bx((L / 2, s * .062, z), (L, .025, .13), I, RY(.05 * stage if z > 1 and z < 2 else 0), 1) for s in (1, -1)]; p += [bx((.10 + k * .27, s * .078, z), (.045, .03, .045), I) for k in range(int(L / .27)) for s in (1, -1)]
    p += [bx((W / 2, -.10, z), (W * .96, .10, .16), BEAM(), None, 1) for z in (.8, 2.6) if stage < 2 or z > 2]; return p
JOBS = [('kwalk', kwalk), ('kdeck0', lambda: kdeck(-.85)), ('kdeck1', lambda: kdeck(2.85)), ('ramcart', ramcart), ('ramwheel', ramwheel), ('ramlog', ramlog), ('ladder', ladder), ('door0', lambda: leaf(0)), ('door1', lambda: leaf(1)), ('door2', lambda: leaf(2))]
if __name__ == '__main__':
    clear(); done = []
    for n, f in JOBS: ps = f(); o = join(n, *ps) if len(ps) > 1 else ps[0]; o.name = n; done.append(only([o], lambda: vcol(o)))
    for q in done: q.hide_set(False); q.hide_render = False
    keep_ = set(done); [bpy.data.objects.remove(q) for q in list(bpy.data.objects) if q not in keep_]; export('siege')
    if os.environ.get('SHOT'):
        for q, l in zip(done, ((0, 0, 0), (0, 0, 0), (15, 0, 0), (-3, -16, 0), (-.0, -16, .46), (2.6, -16, 1.15), (5.2, -16, 0), (7, -16, 0), (9.6, -16, 0), (12.2, -16, 0))): q.location = l
        shot('siege', (6, -36, 13), (4, -6, 1.5), (1600, 900), 36)
