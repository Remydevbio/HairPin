"""Fine surface pictures for the vehicles, all made here: cloth, leather and scratches. python3 tools/assets/detail.py -> public/assets/tex/prop_{weave,grain,wear}.webp
weave, grain: slope left-right, slope up-down, height; wear: scratches, blotches, fine noise. All repeat without a seam."""
import os; import numpy as np; from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets', 'tex'); N = 512; rng = np.random.default_rng(5); y, x = np.mgrid[0:N, 0:N] / N
def blur(a, s): f = np.fft.fftfreq(N); g = np.exp(-2 * (np.pi * s) ** 2 * (f[:, None] ** 2 + f[None] ** 2)); return np.fft.ifft2(np.fft.fft2(a) * g).real
def norm(a): return (a - a.min()) / (a.max() - a.min())
def noise(s): return norm(blur(rng.normal(size=(N, N)), s))
def slopes(h, k): return np.stack([np.clip(.5 - (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k, 0, 1), np.clip(.5 + (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k, 0, 1)], -1)
def save(n, a): f = os.path.join(OUT, f'prop_{n}.webp'); Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8)).save(f, quality=88, method=6); print(n, os.path.getsize(f) // 1024, 'kB')
# cloth: threads over and under each other
T = 28; u, v = x * T, y * T; over = (np.floor(u) + np.floor(v)) % 2; fu, fv = u % 1 - .5, v % 1 - .5; a = np.sqrt(np.clip(1 - (fv * 2.05) ** 2, 0, 1)) * (.62 + .38 * np.cos(fu * np.pi)); b = np.sqrt(np.clip(1 - (fu * 2.05) ** 2, 0, 1)) * (.62 + .38 * np.cos(fv * np.pi)); h = blur(np.where(over > 0, a, b), .9) + .16 * (noise(1.1) - .5) + .1 * (noise(14) - .5); h = norm(h); save('weave', np.dstack([slopes(h, 1.5), h[..., None]]))
# leather: cells with creases between them, at two sizes
def cells(n):
    p = (np.stack(np.meshgrid(np.arange(n), np.arange(n)), -1).reshape(-1, 2) + rng.uniform(.08, .92, (n * n, 2))) / n; q = np.concatenate([p + (i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)]); q = q[((q > -.12) & (q < 1.12)).all(1)]; d1, d2 = np.full((N, N), 9.), np.full((N, N), 9.)
    for px, py in q: d = np.hypot(x - px, y - py); d2 = np.minimum(d2, np.maximum(d, d1)); d1 = np.minimum(d1, d)
    return np.clip((d2 - d1) * n / .32, 0, 1)
h = norm(blur(.62 * cells(24) ** .6 + .3 * cells(52) ** .7 + .14 * noise(2), 1.1)); save('grain', np.dstack([slopes(h, 1.7), h[..., None]]))
# scratches
s = np.zeros((N, N))
for _ in range(190):
    a = rng.normal(.35, .5) if rng.random() < .7 else rng.uniform(0, np.pi); L = int(rng.uniform(20, 240)); c = rng.uniform(0, N, 2); bend = rng.normal(0, .0016); t = np.arange(L); an = a + bend * t; px = (c[0] + np.cumsum(np.cos(an))).astype(int) % N; py = (c[1] + np.cumsum(np.sin(an))).astype(int) % N; s[py, px] = np.maximum(s[py, px], rng.uniform(.25, 1) * np.sin(np.pi * (t + .5) / L) ** .5)
s = np.clip(blur(s, .7) * 2.1, 0, 1); g = np.clip(.5 + (.6 * (noise(26) - .5) + .4 * (noise(9) - .5) + .22 * (noise(3) - .5)) * 1.9, 0, 1); save('wear', np.dstack([s, g, noise(.8)]))
