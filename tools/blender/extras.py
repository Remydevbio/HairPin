"""What sticks out of the shop's suits: capes, shells, wings, tails. blender -b -P tools/blender/extras.py -- <id>   Writes public/assets/models/suit_<id>.glb.
Modelled round the standing body; every part is named after the bone it hangs on. `_fly`: hangs straight down from its hinge and is lifted by the wind. `_tail`: modelled straight back from its root; the game bends it round the seat (src/render/tail.js). `_pack`: carried on the back, makes room for a backrest. `_wingL`, `_wingR`: turn at their root."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kitlib import *
ID = sys.argv[sys.argv.index('--') + 1]; reset(); N = {}; D = np.load(f'{RAW}/rider_map.npz'); J = dict(zip([str(k) for k in D['Jn']], D['J'])); part = D['part']; pts = D['pos'][part == 0]; yaw = float(D['YAW']); AN = D['AN']
def lea(a): return Matrix.Rotation(math.radians(a), 3, 'X')
# the half-sitting rest pose of the game, bone by bone (as in rider_finish.py)
REST = {'hips': lea(-6), 'chest': lea(6), 'neck': lea(3), 'head': lea(0), 'shinL': lea(4), 'shinR': lea(4), 'footL': lea(4), 'footR': lea(4), 'armL': Matrix.Rotation(math.radians(4), 3, 'Y') @ lea(-46), 'armR': Matrix.Rotation(math.radians(-4), 3, 'Y') @ lea(-46)}
for s_, n_ in ((1, 'L'), (-1, 'R')): a_, b_, c_ = (Vector(J[k + n_]) for k in ('arm', 'fore', 'hand')); REST['fore' + n_] = REST['arm' + n_] @ Matrix.Rotation(math.radians(52), 3, (b_ - a_).cross(c_ - b_))
def put(name, objs, hinge=None):
    bone = name.split('_')[0]; o = join(name, objs); M = REST[bone].to_4x4(); at = Vector(J[bone])
    if hinge is None: o.data.transform(M @ Matrix.Translation(-at)); o.location = (0, 0, 0)
    else: o.data.transform(Matrix.Translation(-Vector(hinge))); o.location = M @ (Vector(hinge) - at) # hangs in its own direction, only the hinge travels with the bone
    N[name] = o
low = pts[(np.abs(pts[:, 0]) < .2) & (pts[:, 2] > .8)]; PH = np.arctan2(low[:, 0], -(low[:, 1])); RR = np.hypot(low[:, 0], low[:, 1])
def rad(z, a, wide=.02): # how far the body reaches at a height, in a direction (0 ahead, PI behind)
    d = np.abs((PH - a + PI) % (2 * PI) - PI); k = (np.abs(low[:, 2] - z) < wide) & (d < .16); return float(np.percentile(RR[k], 90)) if k.any() else .1
def on(z, a, off=0.): r = rad(z, a) + off; return Vector((r * sin(a), -r * cos(a), z)) # a point on the body
AZ = np.arctan2(low[:, 0], -(low[:, 1] + .012)); RC = np.hypot(low[:, 0], low[:, 1] + .012); TH = np.arctan2(RC, low[:, 2] - 1.3); RH = np.hypot(RC, low[:, 2] - 1.3); SIDE_ = {}
def side_(a): # outline of the body in the half plane that leaves the neck in direction a, from the collar seam down: distance from the neck, height, way walked
    a = (a + PI) % (2 * PI) - PI; key = round(a, 3)
    if key not in SIDE_:
        k = np.abs((AZ - a + PI) % (2 * PI) - PI) < .12; t = np.linspace(.2, 2.3, 85); h = np.array([np.percentile(RH[k][m], 75) if (m := np.abs(TH[k] - q) < .035).any() else np.nan for q in t]); ok = ~np.isnan(h); h = np.convolve(np.pad(np.interp(t, t[ok], h[ok]), 2, 'edge'), np.ones(5) / 5, 'valid'); r, z = h * np.sin(t), 1.3 + h * np.cos(t); i = int(np.argmax(z < 1.431 - .037 * max(0, cos(a)) ** 1.6)); r, z = r[i:], z[i:]; SIDE_[key] = r, z, np.concatenate([[0], np.cumsum(np.hypot(np.diff(r), np.diff(z)))])
    return SIDE_[key]
def drape(a, d, off=0., way=False): # a point `d` metres below the collar seam, measured on the body; way: also the direction out of the body
    r, z, l = side_(a); f = lambda q: Vector((float(np.interp(q, l, r)), float(np.interp(q, l, z)))); p, t = f(d), f(d + .012) - f(max(0, d - .012)); n = Vector((-t.y, t.x)).normalized(); out = lambda v: Vector((v.x * sin(a), -v.x * cos(a), v.y)); q = out(p + n * off) - Vector((0, .012, 0)); return (q, out(n)) if way else q
def ringed(d, off, n=40): return [drape(a, d(a) if callable(d) else d, off - .007 * sin(a) ** 2) for a in (k / n * 2 * PI for k in range(n))] # all the way round the neck
def evenly(P, gap): # a closed line with points at equal distances
    A = np.array([tuple(p) for p in P + P[:1]]); l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(A, axis=0), axis=1))]); n = 2 * round(l[-1] / gap / 2); return [Vector([float(np.interp(l[-1] * k / n, l, A[:, c])) for c in range(3)]) for k in range(n)]
GOLD, STEEL, BLACK = mat('gold', '#e8b23a', .22, 1.), mat('steel', '#c3c7cc', .26, .97), mat('black', '#141416', .5); WHITE = mat('white', '#f3f0e8', .4); FUR = mat('fur_cloth', '#f6f3ec', .95); BRASS = mat('brass', '#c08a3e', .32, .95)
def foot(p, s): x, y, z = p; c, q = cos(yaw), sin(yaw); return Vector((s * (x * c - y * q + AN[0]), x * q + y * c + AN[1], z)) # boot coordinates: x out, y back, z up
def footed(o, s): # an object modelled in boot coordinates
    for v in o.data.vertices: v.co = foot(v.co, s)
    if s < 0: o.data.flip_normals()
    o.data.update(); return o
def curl(pts, r, m, seg=10, bend=8, n=''): return tube([tuple(p) for p in pts], r, m, seg, bend=bend)
def flower(at, d, r, m, core, n=5): d = Vector(d).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); return [scale3(ball((0, 0, 0), r * .3, core, 8), (1, 1, 1), tuple(Vector(at) + d * r * .2))] + [petal(at, d, u * cos(k / n * 2 * PI) + w * sin(k / n * 2 * PI), r, m) for k in range(n)]
def petal(at, d, e, r, m): o = scale3(ball((0, 0, 0), 1, m, 8), (r * .52, r * .36, r * .13), (r * .55, 0, 0)); M = Matrix((e, d.cross(e), d)).transposed().to_4x4(); o.data.transform(Matrix.Translation(at) @ M); return o
def links(p, step_, n, r, m): return [turn_to(scale(lathe([(-.0022, r * .72), (0, r), (.0022, r * .72)], m, 12, 'Z', closed=True), (1.35, .8, 1.3)), step_, i, p) for i in range(n)]
def turn_to(o, s, i, p): d = Vector(s).normalized(); M = Vector((1, 0, 0)).rotation_difference(d).to_matrix().to_4x4() @ Matrix.Rotation(PI / 2 * (i % 2), 4, 'X'); o.data.transform(Matrix.Translation(Vector(p) + Vector(s) * i) @ M); return o
def cloth(top, bottom, long, m, n=22, rows=18, waves=5, deep=.022, thick=.004, power=1.3, much=1.8, bow=.03): # hangs from z = 0, y back; top, bottom: half widths
    v = [[((top + (bottom - top) * t ** .8) * x, bow * (1 - x * x) * (1 - t) + deep * t ** .7 * sin(x * waves * PI + .6) * (.6 + .4 * t), -long * t) for x in (k / n * 2 - 1 for k in range(n + 1))] for t in (i / rows for i in range(rows + 1))]
    o = solid(loft(v, m, cap=False, closed=False, smooth=80), thick); l = o.data.uv_layers.new(name='UVMap'); [setattr(l.data[q.index], 'uv', (much * min(1, max(0, -o.data.vertices[q.vertex_index].co.z / long)) ** power, 0)) for q in o.data.loops]; return o

def pyjamas():
    P, W, K = mat('bunny_cloth', '#f49ab8', .95), mat('bunnywhite_cloth', '#fff4f7', .95), mat('glass', '#0b0c0e', .06)
    for s, n in ((1, 'L'), (-1, 'R')):
        ears = [o for q in (1, -1) for o in (tube([(q * .022, -.075, .085), (q * .03, -.06, .125), (q * .046, -.02, .165), (q * .06, .012, .16)], lambda t: .0065 + .0125 * sin(min(1, t * .9 + .1) * PI) ** .7, P, 10, bend=6), tube([(q * .023, -.083, .092), (q * .031, -.07, .13), (q * .046, -.033, .163)], lambda t: .003 + .0075 * sin(min(1, t * .9 + .05) * PI), W, 8, bend=6))]
        face = [ball((q * .026, -.142, .066), .0085, K, 12) for q in (1, -1)] + [ball((0, -.186, .05), .0085, mat('nose', '#d8416f', .4), 10), ball((.013, -.178, .036), .0135, W, 12), ball((-.013, -.178, .036), .0135, W, 12), ball((0, .098, .06), .03, W, 14)]; put('foot' + n, [footed(o, s) for o in ears + face])
def hawaii():
    cols = [mat(a, b, .7) for a, b in (('f1_cloth', '#ff5f9e'), ('f2_cloth', '#ffd23f'), ('f3_cloth', '#ffffff'), ('f4_cloth', '#ff8a3c'))]; r = []; n = 24
    for k in range(n): a = k / n * 2 * PI; p, o = drape(a, .04 + .115 * (.5 + .5 * cos(a)) ** 1.6, .010 - .008 * sin(a) ** 2, True); r += flower(p, o + Vector((0, 0, .25 * (k % 2))), .032, cols[k % 4], cols[1] if k % 4 != 1 else cols[3])
    put('chest', r)
def worker():
    H, W, T = mat('pouch_leather', '#8a5426', .6), mat('wood', '#b98247', .6), mat('tape', '#ffd21f', .4); z = .955; r = []
    for s in (1, -1): p = on(z, s * 1.45, .024); r += [block(p - Vector((0, 0, .045)), (.045, .1, .095), H, .012), block(p - Vector((-s * .004, 0, .01)), (.05, .104, .03), H, .008), ball(p + Vector((s * .026, 0, -.012)), .006, BRASS, 10)]
    p = on(z, 2.15, .05); r += [tube([p + Vector((0, .0, -.17)), p + Vector((0, 0, .05))], .0105, W, 10, bend=0), block(p + Vector((0, 0, .062)), (.03, .1, .03), STEEL, .005), lathe([(-.012, .0001), (-.012, .034), (.012, .034), (.012, .0001)], T, 20, 'X', tuple(on(z, -2.1, .03) - Vector((0, 0, .03)))), tube([on(z, 2.15, .01), p + Vector((0, .02, -.02)), on(z, 2.5, .01)], .006, STEEL, 8)]; put('hips', r)
def cow():
    P, W, K = mat('udder', '#f29aaa', .5), mat('hide_cloth', '#f7f3ec', .9), mat('tuft_cloth_flow', '#19181b', .9); c = on(.955, 0, -.012); f = [(ell((0, c.y, .945), (.07, .055, .055)),)] + [(caps((sx * .034, c.y - .035, .925 + sy * .02), (sx * .042, c.y - .078, .905 + sy * .034), .0135, .0095), 0, .012) for sx in (1, -1) for sy in (1, -1)]
    h = on(.965, PI, -.03); T = lambda d, x=0., z=0.: h + Vector((x, d, z)); tail = curl([T(d) for d in np.linspace(0, .53, 28)], lambda t: .021 - .0085 * t, W, 12, bend=0); tu = [flow(curl([T(.5), T(.55, .018 * cos(a), .018 * sin(a)), T(.62, .034 * cos(a), .034 * sin(a)), T(.685 + .02 * cos(a * 2), .02 * cos(a + .7), .02 * sin(a + .7))], lambda t: .006 + .017 * sin(min(1, t + .12) * PI) ** .8, K, 8), T(.5), .2) for a in (k / 5 * 2 * PI for k in range(5))]
    put('hips', [blob('udder', (-.13, c.y - .13, .84), (.13, c.y + .08, 1.03), .003, f, [P], 1300)]); put('hips_tail', [tail] + tu, h)
def convict():
    I = mat('iron', '#6c7077', .4, .9)
    for s, n in ((1, 'L'), (-1, 'R')):
        a, b = Vector(J['fore' + n]), Vector(J['hand' + n]); d = (b - a).normalized(); p = a + (b - a) * .8; put('fore' + n, [aim(lathe([(-.013, .049), (-.013, .056), (.013, .056), (.013, .049)], STEEL, 28, closed=True), d, p), aim(block((0, 0, .058), (.02, .02, .016), STEEL, .004), d, p)] + links(p + Vector((0, .055, -.01)), (.004 * s, .012, -.02), 4, .0125, STEEL))
    a, b = Vector(J['shinL']), Vector(J['footL']); d = (b - a).normalized(); p = a + (b - a) * .86; put('shinL', [aim(lathe([(-.02, .066), (-.02, .077), (.02, .077), (.02, .066)], I, 30, closed=True), d, p), aim(block((0, 0, .08), (.026, .03, .02), I, .005), d, p)] + links(p + Vector((.0, .085, 0)), (.0, .022, -.018), 5, .017, I))
def chef():
    W, R = mat('wood', '#c1905a', .6), mat('neck_cloth', '#c42b2f', .8); r = []; c = on(1.22, PI, .03)
    for s in (1, -1):
        a = Vector((s * .15, c.y + .01 + .012 * s, 1.05)); b = Vector((-s * .15, c.y + .035 + .012 * s, 1.47)); d = (b - a).normalized()
        if s > 0: r += [tube([a, b], .0085, W, 10, bend=0), aim(scale3(ball((0, 0, 0), 1, W, 16), (.052, .012, .034), (0, 0, 0)), d, b + d * .04)]
        else:
            r += [tube([a, b], .0085, STEEL, 10, bend=0)]; u = d.orthogonal().normalized(); w = d.cross(u)
            for k in range(6): e = u * cos(k / 6 * PI) + w * sin(k / 6 * PI); r.append(tube([b + e * (.036 * sin(q * PI)) * (1 if q < 1 else -1) + d * (.13 * sin(q * PI / 2 if q < 1 else (2 - q) * PI / 2)) if False else b + e * (.042 * sin(q * 2 * PI)) + d * (.062 * (1 - cos(q * 2 * PI))) for q in (i / 12 for i in range(13))], .0018, STEEL, 5, bend=0))
    r += [scale3(ball((0, 0, 0), .02, R, 12), (1, .8, 1), tuple(on(1.395, 0, .012)))] + [strip(path([on(1.39, 0, .015), on(1.35, s * .25, .022), on(1.30, s * .42, .018)]), lambda t: .016 + .034 * t, R, .004, (.8, 0, .6 * s)) for s in (1, -1)]; put('chest', r)
    T = mat('towel_cloth', '#e8e6de', .95); p = on(.96, 1.75, .02); put('hips', [strip([p + Vector((0, 0, .03)), p + Vector((.016, 0, .0)), p + Vector((.02, 0, -.09)), p + Vector((.024, .01, -.2))], .085, T, .008, (0, 1, 0))])
def tux():
    K, S = mat('satin', '#08080a', .25), mat('tail_cloth_flow', '#141418', .7); c = on(1.402, 0, .014); r = [blob('bow', (c.x - .1, c.y - .05, c.z - .05), (c.x + .1, c.y + .04, c.z + .05), .0025, [(ell((s * .037, c.y, c.z), (.035, .013, .024)), 0, .004) for s in (1, -1)] + [(ell((0, c.y - .005, c.z), (.012, .013, .013)), 0, .004)], [K], 700)]
    p = on(1.27, .55, .008); n = Vector((sin(.55), -cos(.55), .25)); R = mat('rose_cloth', '#c4162c', .7); r += flower(p, n, .02, R, R, 6) + flower(p + n * .008, n, .013, R, R, 4) + [curl([p, p + Vector((.004, 0, -.02)), p + Vector((0, 0, -.045))], .002, mat('leaf', '#2f7a3a', .6), 6)]; put('chest', r)
    hinge = (0, .085, .985); tails = []
    for s in (1, -1): o = cloth(.07, .035, .5, S, 10, 14, 1.2, .012, .006, 1.4, 1.5, .0); move(o, (s * .072, 0, 0)); tails.append(o)
    put('hips_fly', [move(o, hinge) for o in tails] + [ball((s * .05, .1, .97), .0085, K, 10) for s in (1, -1)], hinge)
def ballet():
    r = []; T = [mat('tulle1_cloth_flow', '#ffc6da', .9), mat('tulle2_cloth_flow', '#ff9dc2', .9), mat('tulle3_cloth_flow', '#ffe3ec', .9)]; B = mat('ribbon', '#f0609a', .35)
    for j, (z, R, tilt, m) in enumerate(((.965, .33, .02, T[0]), (.952, .35, -.035, T[1]), (.94, .325, -.085, T[2]))):
        n = 132; rings = []
        for i in range(7): t = i / 6; rings.append([(lambda a, q: (q * sin(a), -q * cos(a) * .97, z + tilt * t + .02 * t ** 1.4 * sin(a * 22 + j) + .006 * t * sin(a * 9)))(a, (rad(.96, a) + .004) * (1 - t) + R * t + .012 * t * sin(a * 11 + j * 2)) for a in (k / n * 2 * PI for k in range(n))])
        o = solid(loft(rings, m, cap=False, smooth=80), .003); l = o.data.uv_layers.new(name='UVMap'); [setattr(l.data[q.index], 'uv', (.55 * max(0, (o.data.vertices[q.vertex_index].co.xy.length - .15) / .2), 0)) for q in o.data.loops]; r.append(o)
    r.append(tube([on(.975, k / 48 * 2 * PI, .004) for k in range(48)], .011, B, 8, closed=True, bend=0)); p = on(.985, PI, .03); r += [scale3(ball((0, 0, 0), .018, B, 12), (1, .8, 1), tuple(p))] + [tube([p, p + Vector((s * .05, .02, .035)), p + Vector((s * .105, .02, .012)), p + Vector((s * .06, .02, -.02)), p], .0095, B, 8, bend=6, closed=False) for s in (1, -1)] + [strip(path([p, p + Vector((s * .03, .04, -.05)), p + Vector((s * .05, .06, -.13))]), lambda t: .02 + .014 * t, B, .004) for s in (1, -1)]
    put('hips', r)
def bee():
    W, V, Y, K = mat('wing_cloth_flow', '#dcecf6', .3), mat('vein_cloth_flow', '#7d93a5', .5), mat('fluff_cloth', '#ffc93a', .95), mat('sting', '#17130f', .35); c = on(1.27, PI, .005)
    for s in (1, -1):
        r = []
        for q, (L_, w_, up, out) in enumerate(((.42, .15, .62, .75), (.3, .115, .05, .62))):
            d = Vector((s * out, .62, up)).normalized(); e = Vector((-s * up * .9, .1, out * .8)); e = (e - d * e.dot(d)).normalized(); o = c + Vector((s * .03, 0, -.05 * q)); wide = lambda t: w_ * sin(min(1, t * .93 + .04) * PI) ** .75 * (.45 + .75 * t); v = [[tuple(o + d * L_ * t + e * (x * wide(t) * .5 + .02 * t) + d.cross(e) * (.012 * x * x)) for x in (k / 8 * 2 - 1 for k in range(9))] for t in (i / 14 for i in range(15))]
            r.append(flow(solid(loft(v, W, cap=False, closed=False, smooth=80), .003), tuple(o), L_, 1.2)); r += [flow(tube([tuple(o + d * L_ * t + e * (x * wide(t) * .5 * min(1, t * 1.6) + .02 * t) + d.cross(e) * .003 * g) for t in (i / 10 for i in range(11 if abs(x) < .9 else 11))], .0026, V, 5, bend=0), tuple(o), L_, 1.2) for x in (-.98, -.35, .35, .98) for g in ((1,) if abs(x) > .9 else (1.4, -1.4))]
        put('chest_wing' + ('L' if s > 0 else 'R'), r, c + Vector((s * .03, -.012, -.02)))
    put('chest', [furry(evenly(ringed(lambda a: .026 + .012 * cos(a), .004), .02), .023, Y)]); p = on(.93, PI, -.01); put('hips', [tube([p, p + Vector((0, .07, -.0)), p + Vector((0, .15, .035)), p + Vector((0, .2, .085))], lambda t: .036 * (1 - t) ** .8 + .0012, K, 14)])
def furry(P, r, m, tris=2400, seed=1):
    rnd = np.random.RandomState(seed); A = np.array([tuple(p) for p in P]); return blob('fur', A.min(0) - r * 2, A.max(0) + r * 2, .0042, [(ell(tuple(p + rnd.uniform(-1, 1, 3) * r * .12), np.array((1, 1, 1)) * r * rnd.uniform(.82, 1.1)), 0, .007) for p in A], [m], tris)
def ninja():
    W, R, S = mat('grip_cloth', '#7d1a20', .8), mat('sheath', '#0e0f13', .2), mat('scarf_cloth_flow', '#a3222a', .85); r = []; c = on(1.24, PI, .028)
    for s in (1, -1):
        a = Vector((-s * .17, c.y + .008 + .016 * s, .98)); b = Vector((s * .135, c.y + .016 + .016 * s, 1.44)); d = (b - a).normalized(); q = d.cross(Vector((0, 1, 0))).normalized(); bow = lambda t: a + (b - a) * t + q * .016 * sin(t * PI); r += [tube([bow(t) for t in (i / 10 for i in range(11))], .0145, R, 10, bend=0), aim(lathe([(-.003, .0001), (-.003, .036), (.003, .036), (.003, .0001)], GOLD, 24), d, b + d * .006), tube([b + d * .008, b + d * .19], .0125, W, 10, bend=0), aim(lathe([(0, .0001), (0, .0145), (.012, .013), (.014, .0001)], GOLD, 14), d, b + d * .188)] + [aim(lathe([(-.005, .0128), (0, .0148), (.005, .0128)], BLACK, 10), d, b + d * (.03 + i * .024)) for i in range(7)] + [aim(lathe([(-.008, .0155), (.008, .0155)], GOLD, 12), d, a + (b - a) * t) for t in (.02, .72)]
    put('chest', r + [furry_scarf(R=mat('scarf2_cloth', '#a3222a', .85))]); h = tuple(drape(PI, .022, .014)); put('chest_fly', [move(cloth(.022, .042, .52, S, 8, 16, .8, .012, .004, 1.2, 1.9, 0), (h[0] + s * .03, h[1], h[2])) for s in (1, -1)] + [ball(h, .024, mat('scarf2_cloth', '#a3222a', .85), 12)], h)
    p = tuple(on(.965, PI, .012)); put('hips_fly', [move(cloth(.017, .026, .34, mat('belt_cloth_flow', '#a3222a', .8), 6, 12, .6, .008, .004, 1.3, 1.5, 0), (p[0] + s * .024, p[1], p[2])) for s in (1, -1)], p)
def furry_scarf(R): return tube(evenly(ringed(lambda a: .012 + .012 * max(0, cos(a)) + .003 * sin(a * 5), .008), .012), .021, R, 10, closed=True, bend=0)
def turtle():
    A, B, C = mat('shell', '#7a5a2a', .4), mat('shelledge', '#c9a452', .45), mat('shelldark', '#4f3817', .55); c = np.array((0, on(1.2, PI).y - .025, 1.2)); R = np.array((.175, .125, .235)); f = Field(c - R - .03, c + R + .03, .0042); q = f.box(f.lo, f.lo + (f.n - 1) * f.vox)[1]; e = (q - c) / R; f.d = (L(e) - 1) * .13; cx, cz = [], []
    hexs = [(0, 0), (0, .52), (0, -.52), (.5, .27), (.5, -.27), (-.5, .27), (-.5, -.27), (.42, .78), (-.42, .78), (.42, -.78), (-.42, -.78), (0, 1.02), (0, -1.02), (.92, 0), (-.92, 0), (.86, .5), (-.86, .5), (.86, -.5), (-.86, -.5)]; P = np.stack([np.hypot(e[..., 0] - a, (e[..., 2] - b) * 1.0) for a, b in hexs], -1); s2 = np.sort(P, -1); gap = s2[..., 1] - s2[..., 0]; ST = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); back = q[..., 1] > c[1] + .012; f.d = f.d - np.where(back, .011 * ST(.02, .2, gap), 0); f.id = np.where(gap < .055, 1, 0).astype(np.uint8); f.d = np.maximum(f.d, (c[1] - .02) - q[..., 1])
    o = decimate(f.mesh('shell', [A, C]), 6500); ce = np.empty(len(o.data.polygons) * 3, np.float32); o.data.polygons.foreach_get('center', ce); o.data.polygons.foreach_set('material_index', f.ids_at(ce.reshape(-1, 3)).astype(np.int32)); rim = tube([(R[0] * 1.02 * cos(a), c[1] + .0, c[2] + R[2] * 1.02 * sin(a)) for a in (k / 56 * 2 * PI for k in range(56))], .0185, B, 10, closed=True, bend=0)
    straps = [tube([(s * .1, c[1] + .0, 1.36), drape(s * 2.3, .05, .006), drape(s * 1.65, .05, .002), drape(s * 1.05, .06, .004), on(1.28, s * .8, .008), on(1.12, s * 1.0, .008), on(1.05, s * 1.6, .008), (s * .13, c[1], 1.06)], .0105, mat('strap_leather', '#7a4a22', .6), 8, bend=6) for s in (1, -1)]; put('chest', [o, rim] + straps)
def hero():
    C, K = mat('cape_cloth_flow', '#ffc71f', .6), mat('capein_cloth', '#ffc71f', .6); h = tuple(drape(PI, .035, .012)); cape = cloth(.105, .36, .86, C, 30, 26, 4.2, .034, .005, 1.25, 2.3, .018); put('chest_fly', [move(cape, h)], h)
    put('chest', [tube(evenly(ringed(lambda a: .03 + .016 * max(0, cos(a)), .007), .015), .0115, K, 10, closed=True, bend=0), tube([(-.105, h[1] + .002, h[2]), (0, h[1] + .02, h[2] + .004), (.105, h[1] + .002, h[2])], .013, K, 10)] + [aim(lathe([(0, .0001), (0, .026), (.008, .024), (.012, .012), (.012, .0001)], GOLD, 20), (s * .45, -.8, .35), tuple(drape(s * .7, .042, .012))) for s in (1, -1)])
def santa():
    S, G = mat('sack_cloth', '#8a5f36', .95), mat('rope', '#d8b679', .85); c = Vector((.0, on(1.2, PI).y + .1, 1.2)); f = [(ell(tuple(c), (.165, .125, .185)),), (ell(tuple(c + Vector((.07, .02, -.09))), (.1, .09, .1)), 0, .05), (ell(tuple(c + Vector((-.08, .03, -.06))), (.09, .08, .1)), 0, .05), (caps(tuple(c + Vector((-.02, -.02, .15))), tuple(c + Vector((-.06, -.045, .255))), .055, .04), 0, .05), (ell(tuple(c + Vector((-.075, -.05, .3))), (.07, .06, .035)), 0, .03)]; r = [blob('sack', tuple(c - Vector((.26, .22, .3))), tuple(c + Vector((.26, .24, .4))), .0048, f, [S], 3200)]
    k = c + Vector((-.055, -.042, .24)); r += [aim(lathe([(-.008, .045), (0, .054), (.008, .045)], G, 20, closed=True), (-.3, -.2, 1), tuple(k)), curl([k + Vector((0, 0, 0)), drape(-2.4, .05, .022), drape(-1.5, .055, .012), drape(-.95, .07, .012), on(1.27, -.55, .012)], .0085, G)]; r += [block(tuple(c + Vector((.02, .0, .25))), (.1, .08, .1), mat('gift', '#1f8f4d', .45), .006, (.25, .3, .4)), block(tuple(c + Vector((.02, .0, .25))), (.104, .018, .104), GOLD, .003, (.25, .3, .4)), block(tuple(c + Vector((.02, .0, .25))), (.018, .084, .104), GOLD, .003, (.25, .3, .4))]
    put('chest_pack', r); put('chest', [furry(evenly(ringed(lambda a: .024 + .012 * cos(a), .004), .021), .025, FUR)])
    for s, n in ((1, 'L'), (-1, 'R')):
        for bone, a, b, t, R_, rr in (('fore', 'fore', 'hand', .82, .045, .021), ('shin', 'shin', 'foot', .52, .066, .023)): A, B = Vector(J[a + n]), Vector(J[b + n]); d = (B - A).normalized(); p = A + (B - A) * t; u = d.orthogonal().normalized(); w = d.cross(u); put(bone + n, [furry([p + (u * cos(k / 14 * 2 * PI) + w * sin(k / 14 * 2 * PI)) * R_ for k in range(14)], rr, FUR, 1000, 3)])
    put('hips', [furry([on(.925 + .0 * k, k / 34 * 2 * PI, .004) for k in range(34)], .023, FUR, 2200, 4)])
def dino():
    G, L_, Y = mat('skin_leather', '#3f9c46', .55), mat('belly_leather', '#f0dd96', .55), mat('spike', '#ff9a2b', .45); r = []
    def spike(p, d, h, w): d = Vector(d).normalized(); u = Vector((1, 0, 0)); e = d.cross(u); return loft([[tuple(Vector(p) + d * h * t + u * (.016 * (1 - t) ** .8 * cos(a)) + e * (w * (1 - t) ** .75 * sin(a) - .25 * h * t * t)) for a in (k / 10 * 2 * PI for k in range(10))] for t in (0, .3, .6, .85, .995)], Y, smooth=50)
    put('chest', [spike(on(z, PI, -.008), (0, 1, .35), h, .034) for z, h in ((1.4, .07), (1.33, .095), (1.255, .11), (1.18, .105))]); h = on(.95, PI, -.075); line = [h + Vector((0, d, 0)) for d in np.linspace(0, .74, 46)]; R = lambda t: .09 * (1 - t) ** .85 + .009; tail = tube(line, R, G, 22, bend=0); n = len(line) - 1; sp = []
    for k in range(7): i = int((.2 + k * .108) * n); t = i / n; d = Vector((0, 1, 0)); up = Vector((0, 0, 1)); sp.append(spike(line[i] + up * (R(t) * .9), up + d * .3, .085 * (1 - t * .55), .03 * (1 - t * .5)))
    put('hips_tail', [tail] + sp, h); put('hips', [spike(on(z, PI, -.006), (0, 1, .3), .09, .032) for z in (1.03,)])
def knight():
    for s, n in ((1, 'L'), (-1, 'R')):
        a, b = Vector(J['arm' + n]), Vector(J['fore' + n]); d = (b - a).normalized(); o = Vector((s, 0, .25)); o = (o - d * o.dot(d)).normalized(); w = d.cross(o); r = []
        for k, (t, R_) in enumerate(((-.012, .098), (.04, .09), (.088, .081))): c = a + d * t; v = [[tuple(c + (o * cos(q) + w * sin(q)) * (R_ * cos(e * .9) ** .6 if k == 0 else R_ + .006 * (1 - e)) + d * ((.045 * (1 - sin(e * 1.57)) * 0 - .085 * sin(e * 1.5) * (k == 0)) + (.052 * (1 - e) if k else .05 * (1 - e)))) for q in (j / 16 * PI * 1.16 - PI * .58 for j in range(17))] for e in (i / 6 for i in range(7))]; r += [solid(loft(v, STEEL, cap=False, closed=False, smooth=60), .005), tube([v[0][j] for j in range(17)], .0045, GOLD, 6, bend=0)]
        put('arm' + n, r)
    c = Vector((0, on(1.2, PI).y + .032, 1.21)); sh = lambda x, z, k=1.: (x, c.y + .045 * (1 - (x / .17) ** 2) - .02 * (z / .25) ** 2, c.z + z); w = lambda t: .165 * (1 - max(0, (t - .35) / .65) ** 2.1) ** .62 if t < 1 else .0; rows = [i / 16 for i in range(17)]; F = solid(loft([[sh(x * w(t), .2 - .44 * t) for x in (j / 14 * 2 - 1 for j in range(15))] for t in rows], mat('shieldred', '#a81c26', .35), cap=False, closed=False, smooth=60), .012)
    if sum(q.normal.y * q.area for q in F.data.polygons) < 0: pass
    e = [sh(-w(t), .2 - .44 * t) for t in rows] + [sh(w(t), .2 - .44 * t) for t in rows[::-1][1:]]; rim = tube([tuple(Vector(q) + Vector((0, .004, 0))) for q in e], .0095, STEEL, 8, closed=True, bend=0); T = tree([F]); sign = []
    for a, b in ((-.055, -.1), (.055, -.0)): sign.append([(a, b)])
    arc = [(-.055, -.11), (-.055, .02)] + [(-.055 * cos(q), .02 + .055 * sin(q)) for q in (i / 8 * PI for i in range(1, 8))] + [(.055, .02), (.055, -.03)]; sign = [tube([tuple(Vector(sh(-x, z + .03)) + Vector((0, .008, 0))) for x, z in arc], .0105, GOLD, 8, bend=0), solid(mesh('head', [tuple(Vector(sh(-x, z + .03)) + Vector((0, .013, 0))) for x, z in ((.02, -.03), (.09, -.03), (.055, -.085))], [(0, 1, 2)], GOLD, 20), .01)]
    put('chest', [F, rim] + sign + [ball(tuple(Vector(q) + Vector((0, .012, 0))), .008, GOLD, 10) for q in e[::4]])
def astro():
    W, G, O, K = mat('pack', '#e9e9e4', .45), mat('grey', '#8f959b', .5, .4), mat('orange', '#f0641e', .45), mat('hose', '#c9ccd0', .5); y = on(1.2, PI).y + .07; r = [block((0, y, 1.215), (.27, .125, .36), W, .03, seg=3), block((0, y + .06, 1.3), (.18, .03, .11), G, .012), block((0, y + .062, 1.17), (.2, .03, .07), W, .012), block((0, y + .078, 1.17), (.14, .006, .018), O, .002)]
    for s in (1, -1): r += [lathe([(-.15, .0001), (-.15, .03), (-.13, .044), (.12, .044), (.15, .03), (.155, .0001)], W, 20, 'Z', (s * .145, y + .012, 1.22)), lathe([(-.03, .0445), (-.03, .0465), (.0, .0465), (.0, .0445)], O, 20, 'Z', (s * .145, y + .012, 1.27)), lathe([(-.2, .034), (-.17, .018), (-.15, .02)], G, 18, 'Z', (s * .145, y + .012, 1.22)), aim(lathe([(0, .0001), (0, .014), (.006, .012), (.008, .0001)], mat('lampred', '#ff3a22', .4, 0, 2.5), 14), (0, 1, 0), (s * .065, y + .075, 1.3)), curl([(s * .1, y - .03, 1.37), drape(s * 2.45, .055, .026), drape(s * 1.75, .06, .009), drape(s * 1.15, .07, .009), on(1.29, s * .72, .016), on(1.2, s * .35, .02)], lambda t: .0125 + .0012 * sin(t * 190), K)]
    put('chest_pack', r); c = on(1.175, 0, .026); r = [block(tuple(c), (.17, .055, .1), W, .012), block(tuple(c + Vector((0, -.027, .02))), (.13, .008, .035), BLACK, .003)] + [aim(lathe([(0, .0001), (0, .009), (.007, .008), (.008, .0001)], m, 14), (0, -1, 0), tuple(c + Vector((x, -.027, -.025)))) for x, m in ((-.05, mat('btnr', '#e0342b', .4, 0, 1.2)), (-.017, mat('btny', '#ffc21a', .4, 0, 1.2)), (.017, mat('btng', '#35c46a', .4, 0, 1.2)), (.05, G))] + [block(tuple(c + Vector((x, -.0315, .02))), (.024, .003, .02), mat('screen', '#58d7ff', .3, 0, 1.6), .001) for x in (-.04, 0, .04)]; put('chest', r)
def gold():
    P = evenly(ringed(lambda a: .034 + .125 * (.5 + .5 * cos(a)) ** 2, .007, 72), .0165); r = []
    for i, p in enumerate(P): q = P[(i + 1) % len(P)]; d = (q - p).normalized(); o = scale(lathe([(-.0052, .0092), (0, .0142), (.0052, .0092)], GOLD, 12, 'Z', closed=True), (1.25, .85, 1)); o.data.transform(Matrix.Translation(p) @ Vector((1, 0, 0)).rotation_difference(d).to_matrix().to_4x4() @ Matrix.Rotation(PI / 2 * (i % 2), 4, 'X')); r.append(o)
    c = on(1.175, 0, .016); n = Vector((0, -1, .12)).normalized(); r += [aim(lathe([(-.007, .0001), (-.007, .05), (-.002, .056), (.004, .056), (.008, .05), (.005, .045), (.005, .0001)], GOLD, 40), n, tuple(c))] + [tube([tuple(c + Vector((x, -.007, z))) for x, z in [(-.016, -.026), (-.016, .008)] + [(-.016 * cos(q), .008 + .016 * sin(q)) for q in (i / 6 * PI for i in range(1, 6))] + [(.016, .008), (.016, -.006)]], .0042, mat('coinred', '#c5202a', .3), 8, bend=0), solid(mesh('h', [tuple(c + Vector((x, -.0105, z))) for x, z in ((.003, -.006), (.029, -.006), (.016, -.026))], [(0, 1, 2)], mat('coinred', '#c5202a', .3), 20), .005)]; put('chest', r)

globals()[ID](); bpy.context.view_layer.update(); corners(list(N.values()), .2, 32); export('suit_' + ID, list(N.values())); slim('suit_' + ID)
