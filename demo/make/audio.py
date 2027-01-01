# Builds the soundtrack: a music bed that follows the scenes, synthesised sound effects at the stage's cue times,
# and the af_heart voiceover on top, with the music ducked under speech. Everything is made here from code.
import json, numpy as np, soundfile as sf
from scipy import signal

SR = 48000
rng = np.random.default_rng(7)
tl = json.load(open('timeline.json')); cues = json.load(open('cues.json'))
TOTAL = tl['total'] + 0.5; N = int(TOTAL * SR)
SC = {s['id']: s for s in tl['scenes']}

def t_(d): return np.arange(int(d * SR)) / SR
def env(n, a, r, shape=3.0):
    e = np.ones(n); ai = min(n, int(a * SR)); ri = min(n, int(r * SR))
    if ai: e[:ai] = np.linspace(0, 1, ai) ** 2
    if ri: e[-ri:] *= np.linspace(1, 0, ri) ** shape
    return e
def expdec(n, tau): return np.exp(-np.arange(n) / SR / tau)
def bp(x, lo, hi, order=2): return signal.sosfilt(signal.butter(order, [lo, hi], 'bandpass', fs=SR, output='sos'), x)
def lp(x, f, order=2): return signal.sosfilt(signal.butter(order, f, 'lowpass', fs=SR, output='sos'), x)
def hp(x, f, order=2): return signal.sosfilt(signal.butter(order, f, 'highpass', fs=SR, output='sos'), x)
def sweep(f0, f1, d, curve='exp'):
    tt = t_(d); k = tt / d
    f = f0 * (f1 / f0) ** k if curve == 'exp' else f0 + (f1 - f0) * k
    return np.sin(2 * np.pi * np.cumsum(f) / SR)
def noise(d): return rng.standard_normal(int(d * SR))
def tvlp(x, f0, f1):  # time-varying lowpass via one-pole, cutoff moving f0->f1
    n = len(x); fc = np.geomspace(f0, f1, n); a = np.exp(-2 * np.pi * fc / SR); y = np.zeros(n); s = 0.0
    for i in range(n): s = (1 - a[i]) * x[i] + a[i] * s; y[i] = s
    return y
def stereo(x, pan=0.0):  # pan -1..1, or array
    p = np.clip(pan, -1, 1); l = np.cos((p + 1) * np.pi / 4); r = np.sin((p + 1) * np.pi / 4)
    return np.stack([x * l, x * r], 1)
def norm(x, peak=1.0): m = np.max(np.abs(x)) + 1e-9; return x / m * peak
def reverb(x, secs=1.2, wet=0.3, pre=0.02):
    n = int(secs * SR); ir = rng.standard_normal((n, 2)) * expdec(n, secs / 5)[:, None]; ir[:int(pre * SR)] = 0
    ir = np.stack([lp(ir[:, 0], 6000), lp(ir[:, 1], 6000)], 1); ir /= np.sqrt((ir ** 2).sum(0))
    y = np.stack([signal.fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in range(2)], 1)
    return x * (1 - wet) + y * wet

# ---------------- sound effects ----------------
def whoosh(d=0.8, lo=300, hi=5000):
    n = noise(d); y = tvlp(n, lo, hi) * 0.6 + bp(n, 800, 6000) * 0.25
    e = np.sin(np.linspace(0, np.pi, len(y))) ** 2.2; pan = np.linspace(-0.8, 0.8, len(y))
    return stereo(norm(y * e, 0.9), pan)
def riser(d=1.3):
    tt = t_(d); k = tt / d; n = noise(d)
    y = tvlp(n, 200, 9000) * k ** 2 * 0.7 + sweep(180, 1400, d) * 0.25 * k ** 3 + sweep(90, 700, d) * 0.15 * k ** 2
    return stereo(norm(y * env(len(y), 0.05, 0.04), 0.8))
def impact(big=1.0):
    d = 2.2; tt = t_(d); sub = np.sin(2 * np.pi * np.cumsum(55 * np.exp(-tt * 3) + 32) / SR) * expdec(len(tt), 0.55)
    crack = lp(noise(d), 2500) * expdec(len(tt), 0.05) * 0.8; body = lp(noise(d), 400) * expdec(len(tt), 0.25) * 0.6
    y = norm(sub * 1.2 + crack + body, 1.0) * big
    return reverb(stereo(y), 2.0, 0.28)
def hit_soft():
    d = 1.2; tt = t_(d); y = np.sin(2 * np.pi * np.cumsum(90 * np.exp(-tt * 6) + 45) / SR) * expdec(len(tt), 0.3) + lp(noise(d), 1200) * expdec(len(tt), 0.06) * 0.4
    return reverb(stereo(norm(y, 0.8)), 1.4, 0.3)
def pop():
    d = 0.18; y = sweep(420, 980, d) * expdec(int(d * SR), 0.04); return reverb(stereo(norm(y, 0.6)), 0.5, 0.15)
DOTF = [880.0, 1046.5, 1318.5]; dot_i = [0]
def dot():
    f = DOTF[dot_i[0] % 3]; dot_i[0] += 1; d = 0.9; tt = t_(d)
    y = (np.sin(2 * np.pi * f * tt) + 0.35 * np.sin(2 * np.pi * 2 * f * tt) + 0.12 * np.sin(2 * np.pi * 3.01 * f * tt)) * expdec(len(tt), 0.22)
    y[:int(0.004 * SR)] *= np.linspace(0, 1, int(0.004 * SR))
    return reverb(stereo(norm(y, 0.7)), 1.6, 0.35)
def chime(f=659.25):
    d = 3.0; tt = t_(d); parts = [(1, 1.0, 1.4), (2.76, .5, .9), (5.40, .28, .6), (8.93, .15, .35), (2.0, .3, 1.1)]
    y = sum(a * np.sin(2 * np.pi * f * m * tt) * expdec(len(tt), tau) for m, a, tau in parts); y[:200] *= np.linspace(0, 1, 200)
    return reverb(stereo(norm(y, 0.6)), 2.5, 0.45)
def shimmer():
    d = 2.2; tt = t_(d); y = np.zeros(len(tt))
    for f in rng.uniform(2500, 7000, 14): y += np.sin(2 * np.pi * f * tt + rng.uniform(0, 6)) * (0.5 + 0.5 * np.sin(2 * np.pi * rng.uniform(3, 9) * tt))
    y *= np.sin(np.linspace(0, np.pi, len(tt))) ** 2; return reverb(stereo(norm(y, 0.35), np.sin(tt * 3) * 0.6), 2.0, 0.5)
def key():
    d = 0.06; n = noise(d); y = bp(n, 1800, 6500) * expdec(len(n), 0.006) + lp(n, 500) * expdec(len(n), 0.012) * 0.5
    return stereo(norm(y, 0.5), rng.uniform(-0.3, 0.3))
def tick():
    d = 0.03; n = noise(d); y = hp(n, 4000) * expdec(len(n), 0.002) + np.sin(2 * np.pi * 3200 * t_(d)) * expdec(len(n), 0.004) * 0.6
    return stereo(norm(y, 0.4))
def tone(f, d, tau, harm=0.2):
    tt = t_(d); y = (np.sin(2 * np.pi * f * tt) + harm * np.sin(2 * np.pi * 2 * f * tt)) * expdec(len(tt), tau); y[:100] *= np.linspace(0, 1, 100); return y
def tick_ok():
    a = tone(1046.5, 0.5, 0.08); b = tone(1567.98, 0.6, 0.12); y = np.zeros(int(0.7 * SR)); y[:len(a)] += a; o = int(0.07 * SR); y[o:o + len(b)] += b
    return reverb(stereo(norm(y, 0.55)), 0.9, 0.25)
def success():
    y = np.zeros(int(1.8 * SR))
    for i, f in enumerate([1046.5, 1318.5, 1568.0, 2093.0]):
        s = tone(f, 1.2, 0.35, 0.3); o = int(i * 0.075 * SR); y[o:o + len(s)] += s * (1 - i * 0.1)
    return reverb(stereo(norm(y, 0.6)), 1.8, 0.4)
def error():
    y = np.zeros(int(0.5 * SR))
    for i, f in enumerate([329.6, 261.6]):
        tt = t_(0.16); s = signal.square(2 * np.pi * f * tt) * 0.5 * env(len(tt), 0.005, 0.05); s = lp(s, 1800); o = int(i * 0.17 * SR); y[o:o + len(s)] += s
    return reverb(stereo(norm(y, 0.5)), 0.7, 0.2)
def stamp():
    d = 1.4; tt = t_(d); thud = np.sin(2 * np.pi * np.cumsum(120 * np.exp(-tt * 14) + 48) / SR) * expdec(len(tt), 0.22)
    crack = bp(noise(d), 900, 3800) * expdec(len(tt), 0.03); slap = lp(noise(d), 3000) * expdec(len(tt), 0.012)
    return reverb(stereo(norm(thud * 1.3 + crack * 0.8 + slap, 1.0)), 1.0, 0.22)
def down():
    d = 1.1; y = sweep(700, 110, d) * 0.5 * np.sin(np.linspace(0, np.pi, int(d * SR))) + tvlp(noise(d), 6000, 300) * 0.5 * expdec(int(d * SR), 0.5)
    return reverb(stereo(norm(y, 0.6)), 1.5, 0.35)
def glitch():
    d = 0.45; y = np.zeros(int(d * SR))
    for k in range(7):
        o = int(rng.uniform(0, d - 0.05) * SR); L_ = int(rng.uniform(0.01, 0.04) * SR); s = np.round(rng.standard_normal(L_) * 3) / 3; s = bp(s, 600, 5000); y[o:o + L_] += s
    return stereo(norm(y, 0.5), rng.uniform(-0.5, 0.5))
def slide(): return whoosh(0.45, 900, 7000) * 0.8
def swish(): return whoosh(0.32, 2000, 9000) * 0.7
def shuffle():
    y = np.zeros((int(1.3 * SR), 2))
    for i in range(4):
        s = whoosh(0.28, 1500, 8000) * 0.7
        if i % 2: s = s[:, ::-1]
        o = int(i * 0.26 * SR); y[o:o + len(s)] += s
    return y
def suck(): w = whoosh(0.35, 600, 5000); return w[::-1] * 0.7
def blip(): return reverb(stereo(norm(tone(1318.5, 0.25, 0.05, 0.1), 0.35)), 0.6, 0.2)
def click():
    y = np.zeros(int(0.08 * SR))
    for o in (0, int(0.028 * SR)):
        n = noise(0.006); s = bp(n, 2000, 7000) * expdec(len(n), 0.0012); y[o:o + len(s)] += s
    return stereo(norm(y, 0.8))
def type_burst():
    y = np.zeros((int(1.0 * SR), 2))
    for i in range(14):
        s = key(); o = int((i * 0.065 + rng.uniform(0, 0.015)) * SR); y[o:o + len(s)] += s * rng.uniform(0.5, 1.0)
    return y
def zoom():
    d = 0.6; y = sweep(300, 1600, d) * 0.25 * np.sin(np.linspace(0, np.pi, int(d * SR))) + tvlp(noise(d), 500, 8000) * 0.6 * np.sin(np.linspace(0, np.pi, int(d * SR))) ** 2
    return stereo(norm(y, 0.6), np.linspace(-0.4, 0.4, int(d * SR)))
FX = dict(whoosh=lambda: whoosh(), riser=riser, riser_long=lambda: riser(2.6), impact=impact, hit_soft=hit_soft, pop=pop, dot=dot, chime=chime, shimmer=shimmer, key=key, tick=tick,
          tick_ok=tick_ok, success=success, error=error, stamp=stamp, down=down, glitch=glitch, slide=slide, swish=swish, shuffle=shuffle, suck=suck, blip=blip, click=click, type_burst=type_burst, zoom=zoom)
ANCHOR = {'whoosh': 0.5, 'riser': 1.0, 'riser_long': 1.0, 'suck': 1.0}  # fraction of the sound that should land on the cue
sfx = np.zeros((N, 2)); cache = {}
for c in cues:
    ty = c['type']
    if ty in ('key', 'dot', 'glitch', 'tick'): s = FX[ty]()
    else:
        if ty not in cache: cache[ty] = FX[ty]()
        s = cache[ty]
    o = int((c['t'] - ANCHOR.get(ty, 0) * len(s) / SR) * SR)
    if o < 0: s = s[-o:]; o = 0
    e = min(N, o + len(s)); sfx[o:e] += s[:e - o] * c['gain']

# ---------------- music ----------------
BPM = 96; BEAT = 60 / BPM; BAR = 4 * BEAT
def m2f(m): return 440 * 2 ** ((m - 69) / 12)
PROG = [(57, [57, 60, 64, 69]), (53, [53, 57, 60, 65]), (48, [55, 60, 64, 67]), (55, [55, 59, 62, 67])]  # Am F C G
def sec(id_): return SC[id_]['start']
# intensity 0..1 per layer at time t
def lay(tt):
    pad = np.ones_like(tt) * 0.9
    kick = np.interp(tt, [0, sec('idea') - 1, sec('idea'), sec('reply') - 0.5, sec('reply'), sec('proof') - 0.5, sec('proof'), sec('close'), sec('close') + 2], [0, 0, 1, 1, 0.0, 0.0, 1, 1, 0])
    hat = np.interp(tt, [0, sec('rule') - 0.5, sec('rule'), sec('reply') - 0.5, sec('reply'), sec('proof') - 0.5, sec('proof'), sec('close'), sec('close') + 1], [0, 0, 1, 1, 0.3, 0.3, 1, 1, 0])
    arp = np.interp(tt, [0, sec('rule'), sec('rule') + 2, sec('close') - 1, sec('close') + 3], [0, 0, 1, 1, 0])
    sub = np.interp(tt, [0, 2, sec('title'), sec('title') + 0.1, sec('problem'), TOTAL - 3, TOTAL], [0.4, 0.6, 0.6, 1, 1, 1, 0])
    return pad, kick, hat, arp, sub
tt = np.arange(N) / SR
padL = np.zeros(N); padR = np.zeros(N); bass = np.zeros(N); arpy = np.zeros(N); kick = np.zeros(N); hats = np.zeros(N); clap = np.zeros(N)
CH = 2 * BAR; nch = int(TOTAL / CH) + 2
for i in range(nch):
    root, notes = PROG[i % 4]; t0 = i * CH
    if t0 > TOTAL: break
    if tl['total'] - t0 < CH * 1.2 and i % 4 != 0:  # end on A minor
        root, notes = PROG[0]
    d = CH + 1.2; n0 = int(t0 * SR); n = min(int(d * SR), N - n0)
    if n <= 0: break
    seg = np.arange(n) / SR; e = env(n, 0.8, 1.2, 1.5)
    for j, m in enumerate(notes):
        f = m2f(m)
        for det, side in ((-0.0025, 0), (0.0025, 1)):
            v = sum(np.sin(2 * np.pi * f * (1 + det) * h * seg + j) / h ** 1.6 for h in range(1, 7)) * e * 0.06
            (padL if side == 0 else padR)[n0:n0 + n] += v
    fb = m2f(root - 12)
    for b in range(int(CH / (BEAT / 2))):  # eighth-note bass pulse
        o = n0 + int(b * BEAT / 2 * SR); L_ = int(BEAT / 2 * SR * 0.9)
        if o + L_ > N: break
        s = np.arange(L_) / SR; v = (np.sin(2 * np.pi * fb * s) + 0.3 * np.sin(2 * np.pi * 2 * fb * s)) * env(L_, 0.01, 0.12, 2) * (1.0 if b % 2 == 0 else 0.6)
        bass[o:o + L_] += v * 0.35
    arp_notes = [notes[k % 4] + 12 * (1 + (k // 4) % 2) for k in range(8)]
    for b in range(int(CH / (BEAT / 4))):  # sixteenth arpeggio
        o = n0 + int(b * BEAT / 4 * SR); L_ = int(0.22 * SR)
        if o + L_ > N: break
        f = m2f(arp_notes[b % 8]); s = np.arange(L_) / SR; v = (np.sin(2 * np.pi * f * s) + 0.25 * np.sin(2 * np.pi * 3 * f * s)) * expdec(L_, 0.05)
        arpy[o:o + L_] += v * 0.08
nb = int(TOTAL / BEAT) + 1
kd = int(0.45 * SR); ks = np.arange(kd) / SR; KICK = np.sin(2 * np.pi * np.cumsum(110 * np.exp(-ks * 28) + 44) / SR) * expdec(kd, 0.14); KICK[:60] *= np.linspace(0, 1, 60)
hd = int(0.05 * SR); HAT = hp(rng.standard_normal(hd), 7000) * expdec(hd, 0.012)
cd = int(0.25 * SR); CLAP = sum(np.roll(bp(rng.standard_normal(cd), 900, 4000) * expdec(cd, 0.05), int(k * 0.011 * SR)) for k in range(3))
for b in range(nb):
    o = int(b * BEAT * SR)
    if o + kd < N and b % 2 == 0: kick[o:o + kd] += KICK
    if o + cd < N and b % 2 == 1: clap[o:o + cd] += CLAP * 0.25
    for h in range(2):
        oh = o + int(h * BEAT / 2 * SR)
        if oh + hd < N: hats[oh:oh + hd] += HAT * (0.5 if h == 0 else 0.8)
pad_l, kick_l, hat_l, arp_l, sub_l = lay(tt)
clap_l = np.interp(tt, [0, sec('proof') - 0.3, sec('proof'), sec('close'), sec('close') + 1], [0, 0, 1, 1, 0])
pad = np.stack([padL, padR], 1) * pad_l[:, None]
pad = np.stack([lp(pad[:, 0], 3500), lp(pad[:, 1], 3500)], 1)
music = pad + stereo(bass * sub_l) + stereo(kick * kick_l) * 0.9 + stereo(hats * hat_l, 0.25) * 0.5 + stereo(clap * clap_l, -0.15) + stereo(arpy * arp_l, np.sin(tt * 0.7) * 0.5)
music = reverb(music, 2.4, 0.18)
# swell into the title and a lift at the close
music *= np.interp(tt, [0, 1.5, sec('title') - 0.2, sec('title') + 0.6, TOTAL - 4, TOTAL], [0, 0.8, 1.0, 1.0, 1.0, 0])[:, None]

# ---------------- voice ----------------
vo, vsr = sf.read('vo.wav'); vo = signal.resample_poly(vo, SR, vsr); vo = vo[:N]; vo = np.pad(vo, (0, N - len(vo)))
vo = hp(vo, 80); vo = norm(vo, 0.95)
# gentle compression
envv = np.abs(signal.hilbert(vo)); envv = lp(envv, 20, 1)
g = np.where(envv > 0.25, (0.25 / np.maximum(envv, 1e-6)) ** 0.35, 1.0); vo = vo * g; vo = norm(vo, 0.95)
voice = stereo(vo)
# presence lift
voice = voice + stereo(bp(vo, 2500, 6000)) * 0.12
# ducking: music follows the voice envelope
sp = lp(np.abs(vo), 8, 1); sp = sp / (sp.max() + 1e-9)
att = np.clip(sp * 6, 0, 1); duck = 1 - 0.74 * att
duck = lp(duck, 3, 1)
music = music * duck[:, None]

mix = voice * 1.0 + norm(music, 0.24) + norm(sfx, 0.55)
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
sf.write('mix.wav', mix.astype(np.float32), SR, subtype='FLOAT')
print('mix written', round(len(mix) / SR, 2), 's; cues', len(cues))
sf.write('stem-voice.wav', voice.astype(np.float32), SR, subtype='FLOAT'); sf.write('stem-music.wav', norm(music, 0.24).astype(np.float32), SR, subtype='FLOAT'); sf.write('stem-sfx.wav', norm(sfx, 0.55).astype(np.float32), SR, subtype='FLOAT')
