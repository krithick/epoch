# Mixes the game's sounds from public-domain recordings into one small file (assets/sounds.mp3) and a table of where each one starts.
# Every recording is CC0, from OpenGameArt: "Impact" and "Punch" by qubodup, "37 hits/punches" by Independent.nu, "20 Sword Sound Effects" by StarNinjas,
# "Swishes Sound Pack" by artisticdude, "grunts of male death and pain" by thebardofblasphemy, "Footsteps Leather, Cloth, Armor" by HaelDB.
# Usage: python mix.py folder-with-the-unpacked-packs assets
import sys, glob, json, subprocess, numpy as np
SRC, OUT = sys.argv[1], sys.argv[2]; SR = 32000
def find(n): return next(f for f in sorted(glob.glob(SRC + '/**/' + n, recursive=True)) if '__MACOSX' not in f)
def load(n, a=0., b=None): x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', find(n), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], stdout=subprocess.PIPE, stdin=subprocess.DEVNULL).stdout, np.float32).astype(float); return x[int(a * SR):None if b is None else int(b * SR)]
def pitch(x, k): n = int(len(x) / k); return np.interp(np.arange(n) * k, np.arange(len(x)), x)
def band(x, lo=60, hi=9000):
    f = np.fft.rfft(x, len(x) * 2); q = np.fft.rfftfreq(len(x) * 2, 1 / SR); f *= 1 / (1 + (np.maximum(q, 1) / hi) ** 6) * (1 - 1 / (1 + (q / lo) ** 4)); return np.fft.irfft(f)[:len(x)]
def start(x, at=.12, pre=.004): e = np.abs(x); i = int(np.argmax(e > e.max() * at)); return x[max(0, i - int(pre * SR)):]      # begin just before it gets loud: a hit must be on time
def rms(x): return np.sqrt((x ** 2).mean() + 1e-12)
def norm(x, p=1.): return x / (np.abs(x).max() + 1e-9) * p
def shape(x, sec, fade=.5): x = x[:int(sec * SR)].copy(); n = int(len(x) * fade); x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2; k = int(.002 * SR); x[:k] *= np.linspace(0, 1, k); return x
def mix(sec, *layers, drive=1.4, peak=.9):
    o = np.zeros(int(sec * SR))
    for x, g, *d in layers: x = norm(x) * g; i = int((d[0] if d else 0) * SR); m = min(len(x), len(o) - i); o[i:i + m] += x[:m]
    return norm(np.tanh(o * drive), peak)
def thump(f=70, sec=.22, drop=.55): t = np.arange(int(sec * SR)) / SR; ph = 2 * np.pi * np.cumsum(f * (drop + (1 - drop) * np.exp(-t * 22))) / SR; return np.sin(ph) * np.exp(-t * 15)
# Small speakers play nothing below about 120 Hz, so the weight of a blow must also live above it: a short knock that falls in pitch,
# with overtones, and the low part of the recordings driven until it sings an octave or two higher.
def knock(f=300, to=120, sec=.16, dec=26, drive=2.6): t = np.arange(int(sec * SR)) / SR; ph = 2 * np.pi * np.cumsum(to + (f - to) * np.exp(-t * 38)) / SR; return band(np.tanh(np.sin(ph) * drive) * np.exp(-t * dec), 95, 1500)
def warm(x, k=5.): lo = norm(band(x, 40, 260)); return band(np.tanh(lo * k), 120, 900)
def crack(sec=.012): n = int(sec * SR); return band(np.random.default_rng(7).standard_normal(n) * np.exp(-np.arange(n) / (n * .22)), 700, 5000)
def body(k, sec, *layers, low=1., f=300, to=120, dec=26, w=.55, c=.22, drive=1.7): x = mix(sec, *layers, drive=1.2); return mix(sec, (band(x, 36, 9000), 1.), (band(x, 1100, 9000), .5), (warm(x), w), (knock(f, to, min(sec, .3), dec), low), (crack(), c, .002), drive=drive, peak=.95)
hit = lambda n: start(load(f'hit{n:02d}.mp3.flac')); punch = lambda n: start(load(f'qubodupPunch0{n}.flac')); meat = lambda n: start(load(f'qubodupImpactMeat0{n}.flac')); clash = lambda n: start(load(f'sword_clash.{n}.ogg')); blade = lambda n: start(load(f'sword.{n}.ogg'), .25); sw = lambda n: start(load(f'swish-{n}.wav'), .06)
metal, wood, stone = start(load('qubodupImpactMetal.flac')), start(load('qubodupImpactWood.flac')), start(load('qubodupImpactStone.flac'))
S = {}
def put(k, x, sec, fade=.5): S.setdefault(k, []).append(shape(x, sec, fade))
for m, p, b, k in ((2, 1, 6, 1.), (1, 5, 8, .94), (2, 4, 5, .88)): put('cut', body('cut', .46, (band(pitch(blade(b), 1.1), 900, 7500), .38), (band(pitch(meat(m), k), 90, 7000), .95, .006), (band(punch(p)), .85, .004), (thump(84, .2), 1.15, .004), low=.55, f=360, to=150, dec=30), .46)
for m, h, k, q in ((1, 22, .82, 1.), (2, 28, .76, .92), (1, 19, .70, .86)): put('big', body('big', .72, (band(blade(6), 900, 7000), .4), (band(pitch(meat(m), k), 70, 6500), 1., .006), (band(hit(h), 45, 5000), .85), (band(punch(3), 40, 4000), .8), (band(pitch(wood, 1.35), 260, 5000), .30, .012), (band(pitch(meat(3 - m), k * .7), 70, 2600), .45, .07), (thump(62, .34), 1.9, .004), low=.85, f=300 * q, to=105 * q, dec=17, w=.75, c=.3, drive=2.1), .72, .55)
for c, k in ((9, .80), (6, .72)): put('mail', body('mail', .5, (band(pitch(metal, .9), 200, 7000), .9), (band(pitch(clash(c), k), 700, 6000), .34), (band(pitch(meat(2), .9), 90, 3500), .6, .008), (thump(80, .2), 1.0, .004), low=.6, f=330, to=135, dec=26), .5)
for c, k in ((7, .52), (3, .46)): put('helm', body('helm', .75, (band(pitch(clash(c), k), 250, 5200), .85), (band(metal, 150, 6000), .8), (band(punch(4), 50, 3000), .8), (thump(76, .2), .9, .003), low=.6, f=340, to=140, dec=24), .75, .7)
for w, h, k in ((1., 18, 1.), (.88, 14, .9), (1.08, 16, 1.05)): put('shield', mix(.40, (band(pitch(wood, w), 90, 5200), 1.), (band(pitch(stone, k), 60, 2500), .7), (band(hit(h), 60, 2600), .4), (thump(110, .16), .6)), .40)
for c, k in ((2, .86), (3, .80), (4, .90)): put('clang', mix(.62, (band(pitch(clash(c), k), 350, 7200), 1.), (band(metal, 200, 5000), .45)), .62, .75)
for a, b, k in ((1, 5, .74), (8, 4, .70)): put('perfect', mix(1.05, (band(pitch(clash(a), k), 300, 7000), 1.), (band(pitch(clash(b), k * .62), 250, 5000), .6, .012), (band(metal, 150, 5000), .5), (thump(88, .25), .55)), 1.05, .8)
for a, b, k in ((4, 2, .62), (8, 3, .56), (5, 4, .66), (9, 7, .60)): x = mix(.34, (band(pitch(sw(a), k), 120, 3200), 1.), (band(pitch(load(f'sword.{b}.ogg'), 1.05), 700, 4200), .16)); put('swing', x * .8, .34)
for a, k in ((9, .40), (7, .42)): put('heavy', mix(.5, (band(pitch(sw(a), k), 80, 2600), 1.), (band(pitch(sw(3), .5), 80, 2000), .5, .03)), .5)
# the player's own cuts: more edge and more air than an ordinary swing
for a, b, k in ((4, 6, .74), (8, 8, .68), (5, 5, .80)): put('slash', mix(.40, (band(pitch(sw(a), k), 140, 4200), 1.), (band(pitch(blade(b), 1.18), 1400, 9000), .34, .02), (band(pitch(sw(a), k * .5), 60, 900), .5)), .40, .6)
# a limb comes off: edge, wet weight, bone giving way, and what follows
for m, w, h, k in ((1, 1.45, 28, .66), (2, 1.6, 22, .60), (1, 1.3, 19, .54)): put('sever', body('sever', .95, (band(pitch(blade(6), 1.05), 900, 9000), .55), (band(pitch(meat(m), k), 50, 6500), 1.15, .008), (band(pitch(wood, w), 500, 7000), .55, .022), (band(hit(h), 40, 5200), .85, .006), (band(pitch(meat(3 - m), k * .7), 70, 3800), .75, .11), (band(pitch(meat(m), .42), 60, 2400), .5, .25), (thump(54, .42), 1.9, .004), low=.8, f=280, to=95, dec=14, w=.7, c=.3, drive=2.2), .95, .6)
put('roar', mix(1.15, (band(pitch(load('grunts.wav', 40.43, 40.95), .56), 60, 3600), 1.), (band(pitch(load('grunts.wav', 29.87, 30.35), .50), 60, 3000), .8, .03), (band(pitch(load('grunts.wav', 24.0, 25.0), .74), 70, 3200), .55, .06), (thump(46, .5), .8), drive=2.), 1.15, .55)
put('whirl', mix(.95, (band(pitch(sw(9), .30), 70, 2600), 1.), (band(pitch(sw(4), .46), 90, 3400), .8, .16), (band(pitch(sw(8), .42), 90, 3200), .8, .36), (band(pitch(blade(8), .8), 900, 7000), .22, .1)), .95, .5)
put('shatter', mix(.85, (band(pitch(wood, .72), 60, 5200), 1.), (band(pitch(wood, 1.25), 200, 7000), .75, .035), (band(pitch(stone, .8), 60, 3000), .7), (band(hit(36), 50, 4500), .8), (band(pitch(wood, 1.7), 500, 8000), .4, .13), (band(pitch(wood, 1.5), 400, 8000), .3, .22), (thump(60, .35), 1.)), .85, .55)
put('break', mix(.6, (band(wood, 80, 5000), 1.), (band(hit(36), 50, 4500), .8), (thump(70, .3), .8)), .6); put('hit', mix(.4, (band(punch(5), 60, 4500), 1.), (thump(90), .6)), .4); put('thunk', mix(.24, (band(pitch(wood, 1.35), 150, 6000), 1.), (band(meat(2), 200, 4000), .3)), .24)
for h in (24, 19): put('fall', body('fall', .7, (band(hit(h), 40, 2600), 1.), (band(pitch(metal, .8), 300, 5000), .25, .05), (band(pitch(load('step_metal (3).ogg'), .9), 300, 5000), .25, .11), (thump(58, .3), 1.2), low=.55, f=230, to=95, dec=17, w=.7, c=.1), .7)
# a man in armour thrown on his back
for h, k in ((36, .8), (22, .74)): put('slam', body('slam', .95, (band(pitch(hit(h), k), 45, 3000), 1.), (band(pitch(metal, .62), 200, 5200), .55, .03), (band(pitch(load('step_metal (3).ogg'), .7), 250, 5000), .5, .10), (band(pitch(stone, .6), 60, 1800), .7), (band(pitch(metal, 1.1), 500, 6000), .22, .24), (thump(50, .42), 1.9), low=.9, f=210, to=82, dec=12, w=.8, c=.12, drive=2.1), .95, .55)
for n in ('step_lth1.ogg', 'step_lth2.ogg', 'step_lth4.ogg', 'step_cloth2.ogg'): put('step', norm(band(start(load(n), .3), 70, 2600), .8), .20, .7)
for n in (1, 2): put('splash', norm(band(pitch(sw(6 if n == 1 else 2), .42), 200, 1800), .7), .26, .7)
for a, b in ((6.98, 7.32), (29.87, 30.25), (44.97, 45.26), (40.43, 40.80)): put('ha', norm(band(load('grunts.wav', a, b), 110, 4600), .8), b - a, .45)
for a, b, k in ((20.47, 21.05, .95), (8.39, 8.95, .92), (27.62, 28.25, .9), (47.51, 48.15, .95), (36.18, 36.80, .92), (31.60, 32.20, .96)): put('uh', norm(band(pitch(load('grunts.wav', a, b), k), 100, 4800), .85), (b - a) / k, .5)
for a, b in ((14.70, 15.90), (24.0, 25.3)): put('die', norm(band(load('grunts.wav', a, b), 100, 4600), .85), b - a, .5)
gap = np.zeros(int(.06 * SR)); out, table, at = [gap], {}, len(gap)
for k, l in S.items():
    for x in l: table.setdefault(k, []).append([round(at / SR, 4), round(len(x) / SR, 4)]); out += [x, gap]; at += len(x) + len(gap)
a = np.concatenate(out); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', f'{OUT}/sounds.mp3'], input=a.astype(np.float32).tobytes(), check=True); json.dump(table, open(f'{OUT}/sounds.json', 'w')); print({k: len(v) for k, v in table.items()}, f'{len(a) / SR:.1f} s'); import os; print(os.path.getsize(f'{OUT}/sounds.mp3') // 1024, 'KB')
