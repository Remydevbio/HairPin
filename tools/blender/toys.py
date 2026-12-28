"""The ten vehicles. blender -b -P tools/blender/toys.py -- <id>   Writes public/assets/models/toy_<id>.glb and .cache/toys/<id>.json (seat, hands, feet)."""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kitlib import *
ID = sys.argv[sys.argv.index('--') + 1]; reset(); PI = math.pi
PAINT, PAINT2 = mat('paint', '#d9480f', .32), mat('paint2', '#f2efe6', .35); BLACK = mat('black', '#141416', .55); RUB = mat('rubber', '#1b1b1c', .88); STEEL = mat('steel', '#b9bdc2', .3, .95); DARKM = mat('darkmetal', '#3a3d42', .42, .85); ALU = mat('alu', '#cfd3d6', .38, .9); PLAST = mat('plastic', '#e9e6dc', .5); SEAT = mat('seat_cloth', '#232427', .78); CLOTH = mat('paint_cloth', '#d9480f', .8); CLOTH2 = mat('paint2_cloth', '#f2efe6', .8); HIDE = mat('paint_leather', '#d9480f', .5); HIDE2 = mat('paint2_leather', '#f2efe6', .5); HIDEK = mat('black_leather', '#1a1a1c', .5); RED = mat('red', '#b3160f', .4); BRASS = mat('brass', '#c99a3f', .3, .95); WOOD = mat('wood', '#a9743f', .6); LAMP = mat('lamp', '#ff2a14', .4, 0, 2.5); CHROME = mat('chrome', '#e6e9ec', .12, 1)
N = {}; A = {}
def node(name, objs, origin=(0, 0, 0)): N[name] = join(name, objs, origin)
def grips(l, d=.11, m=RUB): return [tube([(l[0] - s * d / 2 * 0 + (-d / 2 if s < 0 else -d / 2), l[1], l[2]), (l[0] + d / 2, l[1], l[2])], .0165, m, 12, bend=0) for s in (1,)]
def cushion(c, size, m, e=.35, n=10, rot=None, crown=.0):
    """Soft block: a cube blown up a little."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=n, use_grid_fill=True)
    for v in bm.verts:
        q = np.array(v.co); s = np.sign(q) * np.abs(q); m4 = (np.abs(q) ** (2 / e)).sum() ** (e / 2); q = q / max(m4, 1e-6); q *= 1 + 0 * m4; q[2] *= 1 + crown * (1 - q[0] ** 2) * (1 - q[1] ** 2); v.co = Vector(q * np.array(size) / 2)
    me = bpy.data.meshes.new('cushion'); bm.to_mesh(me); bm.free(); me.materials.append(m); o = link(bpy.data.objects.new('cushion', me)); R = Matrix.Identity(4) if rot is None else (Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')); me.transform(Matrix.Translation(c) @ R); shade(o, 180); return o
def sring(cx, cy, cz, a, b, e=2.6, n=36, plane='XZ'):
    r = []
    for k in range(n): t = k / n * 2 * PI; x = a * math.copysign(abs(math.cos(t)) ** (2 / e), math.cos(t)); y = b * math.copysign(abs(math.sin(t)) ** (2 / e), math.sin(t)); r.append((cx + x, cy, cz + y) if plane == 'XZ' else (cx + x, cy + y, cz))
    return r
def cut(o, c):
    m = o.modifiers.new('b', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.solver = 'EXACT'; m.object = c; me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me; bpy.data.objects.remove(c); shade(o, 40); return o
def caster(at, R=.05, W=.032, arm=.045, m=DARKM, tyre=RUB, twin=False):
    """Swivelling wheel under `at`; the wheel trails behind the pivot."""
    x, y, z = at; o = [lathe([(z + .004, .0001), (z + .004, .032), (z - .012, .034), (z - .02, .018), (z - .03, .0001)], m, 20, 'Z', (x, y, 0))]
    for s in (-1, 1): o.append(loft([[(x + s * (W / 2 + .008) + dx, y + py - w, pz) for dx, py, pz, w in ((-.003, a, b, c), (.003, a, b, c), (.003, a, b, -c), (-.003, a, b, -c))] for a, b, c in ((0, z - .012, .022), (arm * .5, (z + R) / 2, .018), (arm, R, .014))], m, 'fork'))
    o.append(tube([(x - W / 2 - .014, y + arm, R), (x + W / 2 + .014, y + arm, R)], .006, STEEL, 8, bend=0)); return o + wheel(R, W, tyre, PLAST, STEEL, seg=26, at=(x, y + arm, R), rimR=R * .62)
def spline(pts, n):
    """n points evenly along a smooth curve through pts (any number of columns; the first two or three set the length)."""
    P = np.array(pts, float); q = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]]); out = []
    for i in range(1, len(q) - 2):
        for t in np.linspace(0, 1, 24, endpoint=False): a, b, c, d = q[i - 1:i + 3]; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out = np.array(out + [P[-1]]); l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(out[:, :2], axis=0), axis=1))]); w = np.linspace(0, l[-1], n); return np.stack([np.interp(w, l, out[:, k]) for k in range(P.shape[1])], 1)
def rot3(rot): return Matrix.Identity(4) if rot is None else (Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X'))
def soft(c, size, r, m, puff=(0, 0, 0), n=(8, 8, 3), rot=None, tufts=(), wave=0., seed=0, plan=None):
    """Upholstered block with round edges. puff: how far each pair of faces swells; tufts: (x, z, depth, reach) buttons pulled in from the front (-Y); plan: (axis, radius) rounder corners seen along that axis."""
    h = np.array(size) / 2; r = min(r, h.min() * .999); ln = []
    for a in range(3):
        R = max(r, plan[1]) if plan and a != plan[0] else r; e = R * np.tan(np.radians((45, 30, 15))); e = e if R == r else np.unique(np.concatenate([e, R - r + r * np.tan(np.radians((30, 15)))]).round(5))[::-1]; ln.append(np.concatenate([-(h[a] - R) - e, np.linspace(-(h[a] - R), h[a] - R, n[a] + 1), (h[a] - R) + e[::-1]]))
    v, f = [], []; g = np.random.default_rng(seed); K, Q = g.normal(size=(6, 3)) * 13, g.uniform(0, 6, 6)
    for a in range(3):
        b, c2 = (a + 1) % 3, (a + 2) % 3; nb, nc = len(ln[b]), len(ln[c2])
        for sg in (-1, 1):
            o = len(v)
            for x in ln[b]:
                for y in ln[c2]:
                    p = np.zeros(3); p[a], p[b], p[c2] = sg * h[a], x, y; q = np.clip(p, -(h - r), h - r); d = p - q; d /= max(np.linalg.norm(d), 1e-9)
                    if plan: # first the outline, then the round edge along it
                        ab = [k for k in range(3) if k != plan[0]]; R = max(r, plan[1]); q2 = np.clip(p[ab], -(h[ab] - R), h[ab] - R); d2 = p[ab] - q2; S = np.abs(d2).max(); D2 = d2 / max(np.linalg.norm(d2), 1e-9); sq = min(S, R - r); zq = q[plan[0]]; e2 = np.array((S - sq, p[plan[0]] - zq)); e2 /= max(np.linalg.norm(e2), 1e-9); q[ab] = q2 + D2 * sq; d[ab] = D2 * e2[0]; d[plan[0]] = e2[1]
                    w = p / np.maximum(h, 1e-6); w = np.clip(w, -1, 1); u = 1 - w ** 2
                    e = sum(puff[k] * d[k] ** 2 * u[(k + 1) % 3] ** .6 * u[(k + 2) % 3] ** .6 for k in range(3)) + (wave * sum(math.sin(q @ K[k] + Q[k]) for k in range(6)) / 3 if wave else 0); p2 = q + d * (r + e)
                    for tx, tz, dep, rad in tufts: p2[1] += dep * math.exp(-((p2[0] - tx) ** 2 + (p2[2] - tz) ** 2) / rad ** 2 * 2) * max(0, -d[1])
                    v.append(p2)
            for i in range(nb - 1):
                for j in range(nc - 1): q4 = (o + i * nc + j, o + (i + 1) * nc + j, o + (i + 1) * nc + j + 1, o + i * nc + j + 1); f.append(q4 if sg > 0 else q4[::-1])
    o = mesh('soft', v, f, m, 180); o.data.transform(Matrix.Translation(c) @ rot3(rot)); return o
def welt(c, size, r, m, axis=2, rot=None, t=.0042, sides=(-1, 1), out=0., plan=None):
    """The cord sewn into the edges of a cushion: one ring per side of `axis`."""
    h = np.array(size) / 2; a, b = [k for k in range(3) if k != axis]; o = []; q = r * (1 - math.sqrt(.5)); R2 = plan or max(r, .02); pa, pb = h[a] - q + out, h[b] - q + out
    for sg in sides:
        p = []
        for cx, cy, a0 in ((pa - R2, pb - R2, 0), (-(pa - R2), pb - R2, 90), (-(pa - R2), -(pb - R2), 180), (pa - R2, -(pb - R2), 270)):
            for k in range(5): w = math.radians(a0 + k * 22.5); x = np.zeros(3); x[a], x[b], x[axis] = cx + math.cos(w) * R2, cy + math.sin(w) * R2, sg * (h[axis] - q + out); p.append(tuple(x))
        k = tube(p, t, m, 6, 'welt', bend=0, closed=True); k.data.transform(Matrix.Translation(c) @ rot3(rot)); o.append(k)
    return o
def bucket(c, w=.4, d=.4, h=.42, m=BLACK, pad=SEAT, back=.32, t=.012):
    """Moulded racing seat: one curved shell with high sides, a rolled edge and ribbed pads."""
    x, y, z = c; n = 30; # along the middle: y, z, half width, height of the sides, turn of the sides (0 up, 1 forward)
    P = spline([(-d * .62, .045, .33, .012, 0), (-d * .45, .012, .42, .05, .02), (-d * .1, 0, .47, .1, .12), (d * .2, .01, .5, .14, .36), (d * .42, .075, .5, .15, .62), (d * .52 + back * h * .12, h * .34, .49, .125, .84), (d * .52 + back * h * .42, h * .62, .47, .1, .97), (d * .52 + back * h * .7, h * .88, .4, .055, 1), (d * .52 + back * h * .84, h * 1.02, .3, .012, 1)], n)
    def at(i, u, up=0.): yy, zz, hw, H, a = P[i]; a *= math.pi / 2 * .93; N = np.array([0, -math.sin(a), math.cos(a)]); k = abs(u); return np.array([x + w * hw * math.copysign(k * (1.06 - .06 * k ** 3), u), y + yy, z + zz]) + N * (H * max(0, (k - .45) / .55) ** 1.9 + up)
    U = np.linspace(-1, 1, 23); shell = solid(outward(loft([[at(i, u) for u in U] for i in range(n)], m, cap=False, closed=False, smooth=180), (x, y - .1, z + .35), -1), t); shade(shell, 60); edge = [at(i, -1) for i in range(n)] + [at(n - 1, u) for u in U[1:-1]] + [at(i, 1) for i in range(n)][::-1] + [at(0, u) for u in U[1:-1]][::-1]; o = [shell, tube(edge, .0085, PAINT, 8, 'edge', bend=0, closed=True)]
    def cover(i0, i1, wide, th, ribs):
        rows = []
        for i in range(i0, i1 + 1):
            e = min(1, min(i - i0, i1 - i) / 2.2) ** .5; top = []
            for u in np.linspace(-1, 1, 25): side = max(0, 1 - abs(u) ** 7) ** .5; top.append(at(i, u * wide, -.004 + (th * (.8 + .2 * abs(math.cos(u * math.pi * ribs / 2)) ** .5)) * e * side))
            rows.append(top + [at(i, u * wide, -.007) for u in np.linspace(1, -1, 25)])
        k = loft(rows, pad, 'pad', smooth=180); shade(k, 75); return k
    return o + [cover(3, 13, .74, .03, 5), cover(16, n - 4, .72, .03, 5)]
def steering(c, r=.13, tilt=.9, m=BLACK):
    """Wheel tilted back towards the driver; c is its centre."""
    o = [tube([(math.cos(a) * r, math.sin(a) * r * (1 if math.sin(a) > -.7 else .86), 0) for a in (k / 28 * 2 * PI for k in range(28))], .0135, RUB, 10, bend=0, closed=True)] + [block((math.cos(a) * r * .5, math.sin(a) * r * .5, -.004), (r, .026, .006), ALU, .002, (0, 0, a)) for a in (0, PI, -PI / 2)] + [lathe([(-.02, .0001), (-.02, .035), (.006, .035), (.012, .028), (.012, .0001)], m, 20, 'Z')]
    for q in o: q.data.transform(Matrix.Translation(c) @ Matrix.Rotation(-tilt, 4, 'X'))
    return o

def plate(c, size, tilt, back=False):
    """Number plate with a dark rim; the race number is painted in the game."""
    b = block(c, size, mat('plate2', '#f4f2ec', .32), .018 if size[0] > .12 else .008, (tilt, 0, 0)); up = (0, -math.sin(tilt), math.cos(tilt)); w = min(size[0] * .84, size[2] * .84 * 4 / 3); return join('plate', [b, decal(b, c, (-1 if back else 1, 0, 0), up, (w, w * .75), 'number', n=(1, 1)), *[lathe([(0, .0001), (0, .006), (.003, .005), (.004, .0001)], STEEL, 8, 'Y', tuple(Vector(c) + Vector((s * size[0] * .42, 0, 0)) + Vector(up) * size[2] * .38 * q + Vector((0, (1 if back else -1) * size[1] * .5, 0)))) for s in (1, -1) for q in (1, -1)]])
def smoothrings(prof, n, e, k=44, plane='XZ'): return [sring(0, a[0], a[1], a[2], a[3], e, k) for a in spline(prof, n)]
def trike():
    f, r = -.62, .44; Rf, Rr = .254, .137
    node('wF', wheel(Rf, .056, RUB, PAINT2, STEEL, 'knob', 20, Rf * .8, 44, (0, f, Rf)), (0, f, Rf))
    for s, n in ((1, 'L'), (-1, 'R')): node('wB' + n, wheel(Rr, .2, mat('sleeve', '#26272a', .38), PAINT, STEEL, 'slick', at=(s * .36, r, Rr), rimR=.082), (s * .36, r, Rr))
    H, B = Vector((0, f + .235, .62)), Vector((0, f + .19, .47)); st = [tube([(s * .062, f, Rf), (s * .062, f + .1, .42), (s * .05, f + .168, .55)], .0155, PAINT, 12, bend=4) for s in (1, -1)] + [block((0, f + .168, .552), (.15, .055, .03), PAINT, .01, (-.3, 0, 0)), tube([(0, f + .155, .5), (0, f + .245, .7)], .02, DARKM, 14, bend=0), block((0, f + .252, .705), (.07, .07, .045), BLACK, .012, (-.3, 0, 0))]
    st += [tube([(-.36, f + .42, .72), (-.27, f + .39, .73), (-.2, f + .33, .77), (-.1, f + .26, .72), (.1, f + .26, .72), (.2, f + .33, .77), (.27, f + .39, .73), (.36, f + .42, .72)], .0115, CHROME, 12), tube([(-.15, f + .29, .745), (.15, f + .29, .745)], .008, CHROME, 10, bend=0)] + [tube([(s * .25, f + .382, .733), (s * .37, f + .424, .719)], .0175, RUB, 14, bend=0) for s in (1, -1)]
    st += [tube([(s * .07, f, Rf), (s * .2, f, Rf)], .017, ALU, 12, bend=0) for s in (1, -1)] + [lathe([(s * .195, .0001), (s * .195, .021), (s * .2, .021), (s * .2, .0001)], DARKM, 12, at=(0, f, Rf)) for s in (1, -1)] + [tube([(.27, f + .35, .725), (.32, f + .355, .71)], .005, DARKM, 6, bend=0), plate((0, f + .225, .74), (.17, .012, .15), -.35)]
    node('steer', st, (0, f + .19, .52))
    fr = [tube([(0, f + .175, .5), (0, f + .24, .63)], .027, PAINT, 16, bend=0), tube([(0, f + .21, .57), (0, f + .36, .42), (0, -.02, .2), (0, .2, .155), (0, .4, .15)], .024, PAINT, 14), tube([(0, f + .19, .52), (0, f + .3, .36), (0, -.06, .13), (0, .12, .12)], .017, PAINT, 12), tube([(-.24, r, Rr), (.24, r, Rr)], .016, STEEL, 12, bend=0), tube([(-.2, .16, .15), (-.2, .3, .15), (-.13, r, Rr), (.13, r, Rr), (.2, .3, .15), (.2, .16, .15)], .015, PAINT, 12, bend=4), tube([(-.2, .16, .15), (.2, .16, .15)], .015, PAINT, 12, bend=0)] + [tube([(s * .17, .34, .16), (s * .15, .42, .34)], .01, PAINT, 8, bend=0) for s in (1, -1)]
    seat = bucket((0, .2, .19), .4, .38, .36); fr += seat + [decal(seat[0], (0, .4, .42), (-1, 0, 0), (0, .3, 1), (.16, .16), 'bolt', BLACK), decal(seat[0], (0, .4, .3), (-1, 0, 0), (0, .3, 1), (.18, .045), 'hairpin', BLACK)] + [block((s * .225, r, Rr), (.02, .07, .07), DARKM, .01) for s in (1, -1)] + [lathe([(s * .11, .03), (s * .11, .07), (s * .114, .07), (s * .114, .03)], STEEL, 28, at=(0, r, Rr)) for s in (1,)] + [tube([(-.12, .585, .3), (.12, .585, .3)], .009, PAINT, 8, bend=0), block((0, .59, .26), (.05, .012, .035), LAMP, .006)] + [tube([(s * .12, .42, .16), (s * .12, .585, .3)], .009, PAINT, 8, bend=0) for s in (1, -1)]
    node('body', fr); None; A.update(hips=(0, .17, .3), gripL=(.31, f + .403, .727), gripR=(-.31, f + .403, .727), footL=(.15, f + .07, Rf + .1), footR=(-.15, f + .07, Rf + .1), hands='steer', feet='steer', lean=-.12, turn=.45)
def kart():
    f, r = -.45, .42; Rf = .135
    for s, n in ((1, 'L'), (-1, 'R')):
        node('wF' + n, wheel(Rf, .13, RUB, PAINT2, STEEL, 'slick', at=(s * .4, f, Rf), rimR=.075), (s * .4, f, Rf)); node('cB' + n, caster((s * .32, r, .2), .068, .05, .06, DARKM, mat('urethane', '#e2a51b', .45)), (s * .32, r, .2))
    pts = lambda s: [(s * .2, -.66, .1), (s * .23, -.45, .085), (s * .2, -.2, .085), (s * .27, .1, .09), (s * .32, .36, .2), (s * .32, .5, .21)]; fr = [tube(pts(s), .0155, PAINT, 12) for s in (1, -1)] + [tube([(-.32, .46, .21), (.32, .46, .21)], .0155, PAINT, 12, bend=0), tube([(-.24, .02, .088), (.24, .02, .088)], .0145, PAINT, 12, bend=0), tube([(-.34, f, Rf), (.34, f, Rf)], .013, STEEL, 12, bend=0), block((0, -.38, .078), (.4, .5, .008), ALU, .003)]
    nose = loft(smoothrings([(-.768, .126, .17, .016), (-.752, .129, .255, .046), (-.71, .137, .302, .066), (-.65, .149, .314, .068), (-.6, .159, .3, .054), (-.56, .166, .25, .024)], 16, 3.2, 56), PAINT, smooth=180); fr += [nose, decal(nose, (0, -.66, .2), (1, 0, 0), (0, .8, 1), (.36, .09), 'hairpin', PAINT), decal(nose, (0, -.76, .118), (1, 0, 0), (0, .1, 1), (.3, .04), 'checker', PAINT, n=(12, 2)), tube([(-.2, -.745, .075), (.2, -.745, .075)], .011, BLACK, 8, bend=0)]
    pods = [loft([sring(s * .41, a[0], a[1], a[2], a[3], 3, 40) for a in spline([(-.285, .13, .012, .014), (-.272, .13, .045, .043), (-.22, .13, .068, .062), (.0, .13, .076, .068), (.18, .13, .068, .062), (.232, .13, .045, .043), (.245, .13, .012, .014)], 18)], PAINT, smooth=180) for s in (1, -1)]; fr += pods + [decal(pods[i], (s * .45, -.02, .137), (0, s, 0), (0, 0, 1), (.36, .09), w, PAINT) for i, s, w in ((0, 1, 'gripworks'), (1, -1, 'apex'))] + [tube([(s * .24, -.15, .1), (s * .4, -.15, .13)], .011, DARKM, 8, bend=0) for s in (1, -1)] + [tube([(s * .24, .15, .1), (s * .4, .15, .13)], .011, DARKM, 8, bend=0) for s in (1, -1)]
    seat = bucket((0, .17, .115), .4, .4, .44); fr += seat + [decal(seat[0], (0, .4, .43), (-1, 0, 0), (0, .3, 1), (.2, .05), 'hairpin', BLACK), decal(seat[0], (0, .4, .33), (-1, 0, 0), (0, .3, 1), (.13, .13), 'club', BLACK)] + [tube([(-.32, .56, .24), (-.28, .6, .25), (.28, .6, .25), (.32, .56, .24)], .013, BLACK, 10), tube([(0, -.42, .1), (0, -.22, .36)], .012, STEEL, 10, bend=0), plate((0, -.61, .285), (.2, .012, .15), -.42), tube([(.07, -.5, .1), (.06, -.588, .27)], .006, DARKM, 6, bend=0), tube([(-.07, -.5, .1), (-.06, -.588, .27)], .006, DARKM, 6, bend=0)] + [tube([(s * .32, .5, .21), (s * .3, .59, .25)], .012, PAINT, 8, bend=0) for s in (1, -1)] + [tube([(s * .1, -.56, .1), (s * .1, -.55, .24)], .007, DARKM, 8, bend=0) for s in (1, -1)] + [block((s * .1, -.545, .24), (.07, .014, .09), ALU, .006, (.35, 0, 0)) for s in (1, -1)]
    fr += [block((s * .2, .605, .255), (.09, .012, .03), LAMP, .006) for s in (1, -1)]; node('body', fr); node('steer', steering((0, -.215, .4), .135, .75), (0, -.215, .4)); A.update(hips=(0, .13, .22), gripL=(.13, -.215, .41), gripR=(-.13, -.215, .41), footL=(.1, -.45, .23), footR=(-.1, -.45, .23), hands='steer', wheel=True, lean=-.22, turn=1.6, toe=1.0)
def soapbox():
    f, r, R = -.72, .62, .2
    for y, q in ((f, 'F'), (r, 'B')):
        for s, n in ((1, 'L'), (-1, 'R')):
            w = wheel(R, .045, RUB, PAINT2, STEEL, 'slick', at=(s * .46, y, R), rimR=.165) + [lathe([(s * .024, .162), (s * .031, .15), (s * .034, .1), (s * .038, .0001)], PAINT2, 36, at=(s * .46, y, R), smooth=60)]; w += [decal(w[-1], (s * .5, y, R), (0, s, 0), (0, 0, 1), (.298, .298), 'swirl', PAINT2, n=(24, 24), trim=True, off=.002)]; node(f'w{q}{n}', w, (s * .46, y, R))
    prof = [(-1.06, .2, .015, .02), (-1.04, .2, .07, .055), (-.95, .205, .14, .09), (-.75, .225, .21, .125), (-.45, .255, .265, .165), (-.1, .285, .29, .2), (.25, .305, .285, .225), (.5, .315, .25, .22), (.75, .315, .18, .18), (.95, .31, .085, .115), (1.04, .31, .012, .05)]
    body = loft(smoothrings(prof, 46, 2.7, 64), PAINT, smooth=180); whole = copy(body, 'whole'); inner = loft([sring(0, y, z, a, b, 2.7, 44) for y, z, a, b in ((-.6, .27, .17, .09), (-.4, .27, .22, .12), (-.1, .29, .255, .165), (.25, .31, .25, .185), (.42, .32, .2, .15))], BLACK, smooth=75); top = tree([whole]); lip = lambda k: [Vector((p[0], p[1], top.ray_cast(Vector((p[0], p[1], 2)), Vector((0, 0, -1)))[0].z)) for p in sring(0, 0, 0, .215 * k, .34 * k, 2.6, 56, 'XY')]
    hole = loft([sring(0, .0, z, .215, .34, 2.6, 56, 'XY') for z in (.155, .8)], BLACK); hole2 = copy(hole, 'h2'); body = cut(body, hole); inner = cut(inner, hole2); inner.data.flip_normals(); edge = lip(1.004); rim = tube([p - Vector((0, 0, .008)) for p in edge], .0125, HIDEK, 10, closed=True, bend=0)
    fr = [body, inner, rim] + [tube([(-.45, y, R), (.45, y, R)], .012, STEEL, 10, bend=0) for y in (f, r)] + [loft([sring(s * .32, y0, R, .15, .012, 2, 16) for y0 in ()], PAINT) for s in ()] + [block((s * .34, y, R), (.2, .07, .016), DARKM, .006) for s in (1, -1) for y in (f, r)]
    fan = sorted((p for p in edge if p.y < -.17), key=lambda p: math.atan2(p.x, -p.y)); high = [math.cos(math.pi / 2 * (2 * i / (len(fan) - 1) - 1)) ** .6 for i in range(len(fan))]; screen = solid(loft([[p + Vector((0, .055 * q * k, .014 + .125 * q * k)) for p, k in zip(fan, high)] for q in (0, .35, .7, 1)], mat('screen', '#232c33', .06), cap=False, closed=False, smooth=180), .003); trim = tube([p + Vector((0, .055 * k, .014 + .125 * k)) for p, k in zip(fan, high)], .0045, CHROME, 8, bend=0)
    side = [decal(whole, (s * .2, -.2, .3), (0, s, 0), (0, 0, 1), (.56, .14), 'hairpin', PAINT) for s in (1, -1)] + [decal(whole, (s * .2, .56, .33), (0, s, 0), (0, 0, 1), (.17, .17), 'fizzle', PAINT) for s in (1, -1)]; fr += side + [trim] + [tube(sring(0, a[0], a[1], a[2] * 1.001, a[3] * 1.001, 2.7, 56), .0028, BLACK, 5, closed=True, bend=0) for a in spline(prof, 46)[[9, 38]]] + [screen for k in (1,)] + [soft((0, .38, .52), (.24, .1, .2), .045, SEAT, (0, .012, 0), (4, 2, 4)), loft([[(-.012, .5, .5), (.012, .5, .5), (.012, .98, .4), (-.012, .98, .4)], [(-.008, .72, .78), (.008, .72, .78), (.008, .98, .74), (-.008, .98, .74)]], PAINT2), block((0, 1.045, .31), (.03, .02, .05), LAMP, .006)]
    fin = next(o for o in fr if len(o.data.materials) and o.data.materials[0] == PAINT2 and max(v.co.z for v in o.data.vertices) > .75); fr += [decal(fin, (s * .1, .835, .57), (0, s, 0), (0, 0, 1), (.17, .1275), 'number', PAINT2, n=(1, 1)) for s in (1, -1)] + [decal(whole, (s * .062, -.69, .5), (-1, 0, 0), (0, -1, 0), (.075, .52), None, m=PAINT2, n=(5, 30), off=.0015) for s in (1, -1)]; bpy.data.objects.remove(whole); node('body', fr); node('steer', steering((0, -.17, .43), .12, .95), (0, -.17, .43)); A.update(hips=(0, .2, .2), gripL=(.115, -.17, .44), gripR=(-.115, -.17, .44), footL=(.09, -.56, .22), footR=(-.09, -.56, .22), hands='steer', wheel=True, lean=-.3, turn=1.3)
def zz(a, b, x): return b * (1 - min(1, x / a) ** 2.7) ** (1 / 2.7) + .004
def cart():
    W, t = [], CHROME; top, bot = .86, .4; back, front = .42, -.5; xs = lambda u, z: (.27 if z > .6 else .235) * u; ym = lambda z: front + .07 * (top - z) / (top - bot)
    def pt(u, v): # around the basket: u along, v height 0..1
        z = bot + (top - bot) * v; w = .22 + .06 * v; return z, w, front + .09 * (1 - v), back - .015 * (1 - v)
    for i in range(9): # rings
        z, w, a, b = pt(0, i / 8); W.append(tube([(-w, a, z), (w, a, z), (w * 1.08, b, z), (-w * 1.08, b, z)], .0075 if i in (0, 8) else .0024, t, 8 if i in (0, 8) else 5, bend=0, closed=True))
    for k in range(17): # uprights
        for s in (1, -1): u = k / 16; W.append(tube([(s * (.22 + .02 * u), front + .09 + (back - .015 - front - .09) * u, bot), (s * (.28 + .022 * u), front + (back - front) * u, top)], .0024, t, 5, bend=0, cap=False))
    for k in range(11):
        x = -1 + k / 5
        for y0, y1, w0, w1 in ((front + .09, front, .22, .28), (back - .015, back, .24, .302)): W.append(tube([(x * w0, y0, bot), (x * w1, y1, top)], .0024, t, 5, bend=0, cap=False))
        W.append(tube([(x * .22, front + .09, bot), (x * .24, back - .015, bot)], .0024, t, 5, bend=0, cap=False))
    for k in range(9): y = front + .09 + k / 8 * (back - front - .1); W.append(tube([(-.235, y, bot), (.235, y, bot)], .0024, t, 5, bend=0, cap=False))
    fr = [tube([(s * .24, front + .02, .13), (s * .245, .0, .16), (s * .27, .36, .15), (s * .285, .47, .3), (s * .29, .47, .7), (s * .29, .55, .93)], .013, t, 12) for s in (1, -1)] + [tube([(-.24, front + .02, .13), (.24, front + .02, .13)], .012, t, 10, bend=0), tube([(-.275, .4, .16), (.275, .4, .16)], .012, t, 10, bend=0), tube([(-.31, .555, .935), (.31, .555, .935)], .019, PAINT, 14, bend=0), block((0, .557, .937), (.22, .03, .05), PAINT2, .008)] + [lathe([(-.012, .0001), (-.012, .021), (.012, .021), (.012, .0001)], BLACK, 16, at=(s * .32, .555, .935)) for s in (1, -1)] + [cushion((s * .245, front + .015, .135), (.045, .05, .04), PAINT, .6, 4) for s in (1, -1)] + [tube([(s * .235, -.3, .14), (s * .225, -.36, .4)], .009, t, 8, bend=0) for s in (1, -1)] + [tube([(s * .27, .3, .15), (s * .25, .3, .4)], .009, t, 8, bend=0) for s in (1, -1)]
    sign = block((0, front - .012, .7), (.345, .008, .175), PAINT, .01, (.1, 0, 0)); fr += [sign, soft((0, .02, .437), (.4, .66, .07), .03, CLOTH, (0, 0, .008), (6, 9, 1), plan=(2, .07))] + welt((0, .02, .437), (.4, .66, .07), .03, PAINT2, 2, plan=.065); fr += [decal(sign, (0, front - .012, .7), (1, 0, 0), (0, -.0998, .995), (.32, .16), 'toppo', n=(1, 1))]
    lab = [o for o in fr if o.name.startswith('block') and o.data.materials[0] == PAINT2][0]; fr += [decal(lab, (0, .6, .937), (-1, 0, 0), (0, 0, 1), (.16, .04), 'apex', n=(1, 1))]; node('body', W + fr)
    for (x, y), n in (((.24, front + .03), 'cFL'), ((-.24, front + .03), 'cFR'), ((.27, .36), 'cBL'), ((-.27, .36), 'cBR')): node(n, caster((x, y, .15), .058, .03, .045, STEEL, mat('greyrubber', '#4a4c4f', .8)), (x, y, .15))
    A.update(hips=(0, .14, .56), gripL=(.2, front - .0, top + .006), gripR=(-.2, front - .0, top + .006), footL=(.12, -.23, .54), footR=(-.12, -.23, .54), hands='body', lean=.28)
def chair():
    fr = [lathe([(.1, .0001), (.1, .045), (.135, .05), (.15, .036), (.27, .032), (.27, .022), (.33, .0205), (.33, .027), (.4, .03), (.4, .0001)], DARKM, 26, 'Z')]; st = []
    for k in range(5): a = k / 5 * 2 * PI + .314; c, s = math.sin(a), -math.cos(a); st.append(loft([[(c * d + s * w * q[0], s * d - c * w * q[0], z + h * q[1]) for q in ((1, .55), (.8, 1), (-.8, 1), (-1, .55), (-.8, -1), (.8, -1))] for d, z, w, h in spline([(.03, .125, .034, .026), (.12, .122, .029, .023), (.22, .111, .023, .017), (.3, .1, .019, .013), (.335, .095, .017, .009)], 9)], ALU, smooth=50)); node(f'c{k}', caster((c * .315, s * .315, .098), .04, .045, .028, BLACK, BLACK), (c * .315, s * .315, .098))
    node('base', fr + st); T = -.2; up = [block((0, .02, .415), (.24, .3, .035), BLACK, .012), block((0, 0, .435), (.44, .44, .02), BLACK, .009), soft((0, -.01, .47), (.49, .5, .08), .036, CLOTH, (0, 0, .012), (9, 9, 1), None, (), .002, 2, (2, .11))] + welt((0, -.01, .47), (.49, .5, .08), .036, PAINT2, 2, plan=.105)
    B, bs = (0, .235, .81), (.46, .085, .56); up += [soft(B, bs, .036, CLOTH, (0, .016, 0), (9, 1, 11), (T, 0, 0), [(x, z, .017, .075) for x in (-.11, .11) for z in (-.13, .09)], plan=(1, .13))] + welt(B, bs, .036, PAINT2, 1, (T, 0, 0), plan=.125); shell = soft((0, .273, .805), (.43, .05, .52), .024, BLACK, (0, .008, 0), (7, 1, 8), (T, 0, 0), plan=(1, .12)); up += [shell, decal(shell, (0, .33, .94), (-1, 0, 0), (0, .2, 1), (.2, .15), 'number', n=(1, 1), off=.002), decal(shell, (0, .33, .81), (-1, 0, 0), (0, .2, 1), (.18, .09), 'care', BLACK)]
    M = Matrix.Translation(B) @ rot3((T, 0, 0)); up += [lathe([(-.004, .0001), (-.003, .009), (.002, .011), (.006, .0001)], PAINT2, 12, 'Y', tuple(M @ Vector((x, -.0425 + .001, z)))) for x in (-.11, .11) for z in (-.13, .09)]
    up += [loft([[(x, y + .0, z) for x, y, z in ((-.035, .0, .4), (.035, .0, .4), (.035, .03, .4), (-.035, .03, .4))], [(x, y, z) for x, y, z in ((-.035, .27, .42), (.035, .27, .42), (.035, .25, .455), (-.035, .25, .455))], [(x, y, z) for x, y, z in ((-.035, .35, .7), (.035, .35, .7), (.035, .31, .7), (-.035, .31, .7))]], BLACK)]; H, hs = (0, .335, 1.16), (.27, .075, .13); up += [soft(H, hs, .032, CLOTH, (0, .006, 0), (5, 1, 3), (T, 0, 0), plan=(1, .055))] + welt(H, hs, .032, PAINT2, 1, (T, 0, 0), plan=.05)
    up += [tube([(s * .055, .3, 1.02), (s * .055, .345, 1.16)], .008, STEEL, 8, bend=0) for s in (1, -1)]
    for s in (1, -1): up += [tube([(s * .18, .02, .42), (s * .29, .02, .44), (s * .3, .02, .52), (s * .3, .02, .66)], .016, BLACK, 12), tube([(s * .3, .02, .5), (s * .3, .02, .58)], .021, DARKM, 12, bend=0), soft((s * .3, -.02, .685), (.075, .28, .035), .016, HIDEK, (0, 0, 0), (2, 6, 1))]
    up += [tube([(.12, .0, .4), (.26, -.03, .385)], .007, BLACK, 8, bend=0), cushion((.27, -.032, .384), (.05, .025, .014), BLACK, .5, 4), lathe([(-.18, .0001), (-.18, .03), (-.15, .034), (-.14, .0001)], BLACK, 16, 'Y', (0, 0, .405))]; node('body', up); A.update(hips=(0, .06, .6), gripL=(.3, -.12, .725), gripR=(-.3, -.12, .725), footL=(.14, -.62, .44), footR=(-.14, -.62, .44), hands='body', lean=-.12, toe=.5)
def tub():
    E = mat('enamel', '#f4f2ea', .12); prof = [(.62, .24, .15), (.78, .27, .17), (.9, .4, .3), (.95, .52, .42), (.985, .575, .5), (1.03, .59, .55), (1.055, .6, .57), (1.05, .61, .585), (1.02, .61, .59), (.985, .6, .575), (.95, .585, .55), (.92, .5, .42), (.86, .37, .28), (.74, .27, .2), (.4, .25, .185), (.02, .25, .185)]
    def ring(k, zf, zh): return [((1 if True else 1) * k * .41 * math.copysign(abs(math.cos(t)) ** .86, math.cos(t)), .03 + k * .79 * math.copysign(abs(math.sin(t)) ** .8, math.sin(t)), zf + (.22 * max(0, math.sin(t)) ** 2.2 * max(0, (zf - .3) / .3))) for t in (j / 48 * 2 * PI for j in range(48))]
    outer = loft([ring(k, z, 0) for k, z, _ in prof[:7]], PAINT, cap=False, smooth=80); innr = loft([ring(k, z, 0) for k, z, _ in prof[6:]], E, cap=False, smooth=80); outward(outer, (0, 0, .5)); outward(innr, (0, 0, .5), -1); fr = [outer, innr]
    for x in (1, -1):
        for y in (-.48, .52): fr += [loft([sring(x * (.24 + d), y, z, a, b, 2, 14) for d, z, a, b in ()], BRASS)] if False else [tube([(x * .22, y, .3), (x * .31, y, .29), (x * .33, y, .22), (x * .29, y, .165)], lambda t: .036 - .018 * t, BRASS, 12), lathe([(-.02, .0001), (-.018, .04), (0, .052), (.014, .04), (.018, .0001)], BRASS, 20, 'X', (x * .235, y, .305)), lathe([(.16, .0001), (.16, .026), (.176, .03), (.19, .022), (.196, .0001)], BRASS, 18, 'Z', (x * .29, y, 0))]
    for (x, y), n in (((.29, -.48), 'cFL'), ((-.29, -.48), 'cFR'), ((.29, .52), 'cBL'), ((-.29, .52), 'cBR')): node(n, caster((x, y, .17), .066, .042, .05, BRASS, RUB), (x, y, .17))
    y0 = -.7; fr += [tube([(s * .08, y0 + .0, .56), (s * .08, y0 - .0, .72)], .013, BRASS, 12, bend=0) for s in (1, -1)] + [tube([(0, y0, .56), (0, y0, .8), (0, y0 + .05, .87), (0, y0 + .13, .86), (0, y0 + .16, .79)], .017, BRASS, 14), tube([(-.08, y0, .7), (.08, y0, .7)], .012, BRASS, 10, bend=0)]
    for s in (1, -1): fr += [tube([(s * .08 + math.cos(a) * .042, y0 + math.sin(a) * .042, .735), (s * .08 - math.cos(a) * .042, y0 - math.sin(a) * .042, .735)], .008, PLAST, 8, bend=0) for a in (.3, .3 + PI / 2)]
    D = Field((-.09, -.09, -.02), (.09, .1, .17), .004); D.add(*ell((0, .01, .035), (.05, .068, .042)), id=0, k=.01); D.add(*ell((0, -.03, .1), (.034, .036, .034)), id=0, k=.018); D.add(*ell((0, .075, .06), (.02, .025, .012)), id=0, k=.02); D.add(*ell((0, -.068, .094), (.017, .02, .007)), id=1, k=.004); [D.add(*ell((s * .017, -.058, .112), (.006, .006, .007)), id=2, k=.001) for s in (1, -1)]
    duck = decimate(paintf(D, 'duck', [mat('duck', '#ffc400', .3), mat('beak', '#e8590c', .4), BLACK]), 900); move(duck, (.13, -.72, .63)); fr.append(duck); fr += [soft((0, .55, .5), (.4, .1, .2), .046, HIDE2, (0, .012, 0), (8, 1, 4), (-.35, 0, 0), [(x, 0, .012, .06) for x in (-.1, .1)])] + welt((0, .55, .5), (.4, .1, .2), .046, PAINT, 1, (-.35, 0, 0)) + [block((0, .768, .6), (.1, .02, .04), LAMP, .008, (-.3, 0, 0))]; fr += [decal(outer, (s * .4, .1, .43), (0, s, 0), (0, 0, 1), (.22, .22), w, PAINT) for s, w in ((1, 'club'), (-1, 'fizzle'))] + [decal(outer, (0, .8, .48), (-1, 0, 0), (0, .1, 1), (.34, .085), 'hairpin', PAINT), decal(outer, (0, -.8, .44), (1, 0, 0), (0, -.1, 1), (.2, .15), 'number', off=.002)] + [lathe([(-.012, .0001), (-.012, .016), (0, .036), (.012, .03), (.016, .0001)], BRASS, 20, 'Y', (0, y0 + .03, .46))]
    node('body', fr); A.update(hips=(0, .3, .36), gripL=(.4, -.06, .625), gripR=(-.4, -.06, .625), footL=(.14, -.42, .46), footR=(-.14, -.42, .46), hands='body', lean=-.3, toe=.9)
def paintf(F, name, mats):
    o = F.mesh(name, mats); c = np.empty(len(o.data.polygons) * 3, np.float32); o.data.polygons.foreach_get('center', c); o.data.polygons.foreach_set('material_index', F.ids_at(c.reshape(-1, 3)).astype(np.int32)); return o
def luge():
    zb = .13; fr = [loft([[(-a, y, z), (a, y, z), (a, y, z + .012), (-a, y, z + .012)] for y, a, z in ((-.62, .1, zb + .02), (-.5, .13, zb), (.1, .15, zb - .012), (.52, .19, zb), (.72, .2, zb + .02))], ALU, smooth=30)] + [soft((0, .26, zb + .03), (.36, .8, .045), .02, HIDEK, (0, 0, .004), (6, 14, 1), plan=(2, .09)), soft((0, .82, zb + .1), (.3, .2, .07), .03, HIDE, (0, 0, .008), (6, 4, 1), (.35, 0, 0), plan=(2, .07))] + welt((0, .26, zb + .03), (.36, .8, .045), .02, PAINT, 2, sides=(1,), plan=.086) + welt((0, .82, zb + .1), (.3, .2, .07), .03, PAINT2, 2, (.35, 0, 0), sides=(1,), plan=.065) + [tube([(-.17, y, zb + .055), (.17, y, zb + .055)], .0022, BLACK, 5, bend=0) for y in (.0, .13, .26, .39, .52)]
    fr += [tube([(s * .13, -.5, zb), (s * .13, -.9, zb + .05), (s * .11, -1.06, zb + .06)], .014, ALU, 10) for s in (1, -1)] + [tube([(-.26, -.9, zb + .06), (.26, -.9, zb + .06)], .015, STEEL, 12, bend=0)] + [tube([(s * .2, -.9, zb + .06), (s * .27, -.9, zb + .06)], .022, RUB, 12, bend=0) for s in (1, -1)] + [tube([(s * .17, .12, zb), (s * .28, .1, zb + .02), (s * .3, .1, zb + .06), (s * .3, -.02, zb + .065)], .012, STEEL, 10) for s in (1, -1)] + [tube([(s * .3, .06, zb + .065), (s * .3, -.05, zb + .065)], .018, RUB, 12, bend=0) for s in (1, -1)]
    nose = loft(smoothrings([(-1.146, .139, .008, .006), (-1.13, .143, .085, .04), (-1.08, .153, .14, .062), (-1.0, .168, .174, .077), (-.86, .19, .2, .085), (-.72, .2, .2, .07)], 20, 2.6, 44), PAINT, cap=False, smooth=180); fr += [decal(nose, (0, -.92, .3), (-1, 0, 0), (0, -1, 0), (.26, .065), 'hairpin', PAINT)] + [decal(nose, (s * .2, -.86, .19), (0, s, 0), (0, 0, 1), (.2, .05), w, PAINT) for s, w in ((1, 'gripworks'), (-1, 'nobrakes'))]; cutb = block((0, -.75, .1), (.8, .9, .14), BLACK, 0); fr += [solid(nose, .008), plate((0, .93, zb + .09), (.13, .016, .09), 0, True), block((0, .925, zb + .075), (.3, .012, .03), BLACK, .004), block((.11, .938, zb + .076), (.06, .012, .022), LAMP, .004), block((-.11, .938, zb + .076), (.06, .012, .022), LAMP, .004), tube([(-.18, .72, zb + .02), (-.18, .93, zb + .06), (.18, .93, zb + .06), (.18, .72, zb + .02)], .012, ALU, 10, bend=4)]; bpy.data.objects.remove(cutb)
    fr += [block((0, y, zb - .02), (.07, .1, .02), DARKM, .005) for y in (-.52, .56)] + [tube([(-.17, y, .062), (.17, y, .062)], .009, STEEL, 8, bend=0) for y in (-.52, .56)] + [block((0, y, .075), (.2, .035, .028), DARKM, .008) for y in (-.52, .56)]
    node('body', fr)
    for y, q in ((-.52, 'F'), (.56, 'B')):
        for s, n in ((1, 'L'), (-1, 'R')): node(f'w{q}{n}', wheel(.055, .065, mat('urethane2', '#e8e23a', .4), PLAST, STEEL, at=(s * .19, y, .055), rimR=.028, seg=28), (s * .19, y, .055))
    A.update(hips=(0, .1, .24), gripL=(.3, .0, zb + .07), gripR=(-.3, .0, zb + .07), footL=(.12, -.76, .27), footR=(-.12, -.76, .27), hands='body', lean=-1.18, toe=1.5)
def sofa():
    R1 = (-.262, 0, 0); base = soft((0, .03, .245), (1.46, .84, .17), .03, HIDE, (.004, .004, 0), (14, 6, 2), None, (), .0016, 1); rear = soft((0, .39, .55), (1.44, .16, .62), .066, HIDE, (0, .012, .004), (16, 1, 6), None, (), .003, 4); fr = [base, rear] + welt((0, .39, .55), (1.44, .16, .62), .066, PAINT2, 1, sides=(1,))
    for s in (1, -1):
        a, az = (s * .66, 0, .4), (.2, .88, .42); fr += [soft(a, az, .08, HIDE, (.008, .008, .008), (1, 9, 3), None, (), .003, 5 + s, (1, .098))] + welt(a, az, .08, PAINT2, 1, sides=(-1,), plan=.09) + [lathe([(-.006, .0001), (-.004, .017), (.004, .015), (.006, .0001)], BRASS, 14, 'Y', (s * .66, -.446, .52))]
        c, cz = (s * .277, -.06, .388), (.545, .77, .145); fr += [soft(c, cz, .05, HIDE, (.003, .006, .016), (9, 11, 1), None, (), .004, 8 + s, (2, .075))] + welt(c, cz, .05, PAINT2, 2, plan=.07)
        c, cz = (s * .277, .28, .68), (.545, .2, .44); fr += [soft(c, cz, .075, HIDE, (.004, .022, .006), (12, 1, 9), R1, [(x, z, .034, .085) for x in (-.13, .13) for z in (-.02, .1)], .004, 12 + s, (1, .1))] + welt(c, cz, .075, PAINT2, 1, R1, sides=(-1,), plan=.09); M = Matrix.Translation(c) @ rot3(R1); fr += [lathe([(-.006, .0001), (-.004, .011), (.003, .013), (.008, .0001)], PAINT2, 12, 'Y', tuple(M @ Vector((x, -.0895, z)))) for x in (-.13, .13) for z in (-.02, .1)]
        t, tz, tr = (s * .46, .1, .62), (.34, .13, .33), (-.45, 0, s * -.35); fr += [soft(t, tz, .062, CLOTH2, (0, .02, 0), (6, 1, 6), tr)] + welt(t, tz, .062, PAINT, 1, tr, sides=(1,), out=-.004)
    fr += [plate((0, .484, .57), (.24, .012, .17), 0, True), decal(rear, (.42, .6, .6), (-1, 0, 0), (0, 0, 1), (.2, .2), 'wayup', PAINT), decal(rear, (-.42, .6, .6), (-1, 0, 0), (0, 0, 1), (.26, .13), 'care', PAINT)]
    fr += [block((s * .5, y, .13), (.12, .12, .05), WOOD, .01) for s in (1, -1) for y in (-.3, .33)] + [tube([(-.5, -.3, .13), (.5, -.3, .13)], .012, DARKM, 8, bend=0), tube([(-.5, .33, .13), (.5, .33, .13)], .012, DARKM, 8, bend=0), tube([(0, -.44, .2), (0, -.52, .5), (0, -.44, .66)], .014, STEEL, 10)] + [block((s * .6, .483, .42), (.12, .012, .04), LAMP, .006) for s in (1, -1)]
    node('body', fr); node('steer', steering((0, -.42, .7), .14, .7), (0, -.42, .7))
    for y, q in ((-.3, 'F'), (.33, 'B')):
        for s, n in ((1, 'L'), (-1, 'R')): node(f'c{q}{n}', caster((s * .6, y, .16), .06, .045, .045, STEEL, mat('urethane3', '#d9d4c7', .5)), (s * .6, y, .16))
    A.update(hips=(0, .06, .56), gripL=(.135, -.42, .71), gripR=(-.135, -.42, .71), footL=(.16, -.58, .3), footR=(-.16, -.58, .3), hands='steer', wheel=True, lean=-.16, turn=1.4)
def donut():
    n, m = 80, 28; v, f, mi = [], [], []
    for i in range(n):
        a = i / n * 2 * PI; pinch = 1 - .022 * math.exp(-(math.sin(a * 4) / .1) ** 2)
        for j in range(m): b = j / m * 2 * PI; r = .185 * pinch; x = .42 + r * 1.02 * math.cos(b); z = .165 + r * .9 * math.sin(b); z = max(z, .012 + .01 * math.cos(b)); v.append((x * math.cos(a), x * math.sin(a), z))
    for i in range(n):
        for j in range(m): f.append((i * m + j, ((i + 1) % n) * m + j, ((i + 1) % n) * m + (j + 1) % m, i * m + (j + 1) % m)); mi.append(1 if ((i + 5) // 10) % 2 and 0 <= j < m // 2 else 0)
    me = bpy.data.meshes.new('ring'); me.from_pydata(v, [], f); me.update(); ring = link(bpy.data.objects.new('ring', me)); me.materials.append(PAINT); me.materials.append(PAINT2); me.polygons.foreach_set('material_index', mi); shade(ring, 180); bpy.context.view_layer.objects.active = ring
    fr = [ring, lathe([(.075, .0001), (.07, .16), (.1, .26), (.13, .3)], SEAT, 48, 'Z', smooth=80)] + [decal(ring, (0, .7, .2), (-1, 0, 0), (0, 0, 1), (.4, .1), 'hairpin', PAINT, off=.002)] + [decal(ring, (math.cos(a) * .42, math.sin(a) * .42, .5), (-1, 0, 0), (0, -1, 0), (.19, .19), w, PAINT2, off=.002) for a, w in ((PI * .25, 'fizzle'), (PI * 1.25, 'club'))] + [tube([(math.cos(a) * .607, math.sin(a) * .607, .165) for a in (k / 60 * 2 * PI for k in range(60))], .0045, BLACK, 6, closed=True, bend=0)] + [tube([(s * .42, -.13, .325), (s * .43, -.1, .375), (s * .43, .04, .375), (s * .42, .07, .325)], .013, RUB, 10) for s in (1, -1)] + [cushion((s * .42, y, .329), (.095, .085, .014), RUB, .7, 6) for s in (1, -1) for y in (-.13, .07)] + [lathe([(-.6, .012), (-.607, .02), (-.617, .02), (-.62, .011), (-.632, .011), (-.632, .0001)], RUB, 16, 'Y', (0, 0, .165)) for _ in (0,)] + [tube([(0, -.6, .2), (0, -.66, .22), (0, -.6, .26)], .009, RUB, 8)]
    node('body', fr); A.update(hips=(0, .12, .27), gripL=(.43, -.03, .385), gripR=(-.43, -.03, .385), footL=(.17, -.62, .43), footR=(-.17, -.62, .43), hands='body', lean=-.42, toe=.9)
def skate():
    F = Field((-.36, -.92, .14), (.36, .86, 1.0), .0085)
    F.add(*ell((0, -.52, .36), (.27, .32, .17)), k=.02); F.add(*ell((0, -.15, .43), (.24, .42, .22)), k=.09); F.add(*ell((0, .42, .42), (.225, .33, .24)), k=.09); F.add(*caps((0, .36, .5), (0, .42, .86), .235, .25), k=.08)
    F.add(*caps((0, .36, .55), (0, .44, 1.1), .19, .215), k=.012, sub=True); F.add(*rbox((0, .4, .95), (.5, .6, .18), .01), k=.012, sub=True); F.add(*rbox((0, .1, .74), (.15, .2, .26), .1, np.array([[1, 0, 0], [0, .92, -.39], [0, .39, .92]])), k=.04, sub=True)
    # toe cap and stripes are painted in the game
    shoe = decimate(F.mesh('shoe', [mat('shoe', '#d9480f', .42), SEAT]), 8200)
    for q in shoe.data.polygons: c = q.center; a, b = np.array((0, .36, .55)), np.array((0, .44, 1.1)); h = min(1, max(0, (np.array(c) - a) @ (b - a) / ((b - a) @ (b - a)))); q.material_index = int(np.linalg.norm(np.array(c) - a - (b - a) * h) < .19 + .025 * h + .006)
    wid = lambda y: float(np.interp(y, (-.9, -.5, -.1, .1, .45, .8), (.262, .28, .235, .215, .245, .235))); out = lambda z, d: [((wid(p[1] - .06) + d) * p[0], p[1] - .06, z) for p in ((x, y * .795 + d * y, 0) for x, y, _ in sring(0, 0, 0, 1, 1, 2.9, 72, 'XY'))]
    fr = [shoe, tube([(math.cos(a) * .232, .395 + math.sin(a) * .234, .758) for a in (k / 44 * 2 * PI for k in range(44))], .026, CLOTH2, 12, closed=True, bend=0), loft([out(z, d) for z, d in ((.176, -.012), (.18, -.002), (.2, 0), (.205, -.004), (.209, -.004))], mat('sole', '#2a2623', .75), smooth=40), loft([out(z, d) for z, d in ((.208, .0), (.212, .004), (.268, .002), (.276, -.004), (.279, -.02))], PLAST, smooth=40), loft([out(z, d) for z, d in ((.236, .003), (.238, .0062), (.248, .0062), (.25, .003))], PAINT, smooth=40, cap=False)]
    fr += [soft((0, .085, .66), (.2, .03, .3), .014, CLOTH, (0, .008, 0), (6, 1, 8), (-1.0, 0, 0), plan=(1, .07))] + [decal(shoe, (0, .9, .5), (-1, 0, 0), (0, 0, 1), (.2, .15), 'number', off=.002)]
    fr += [lathe([(-.004, .0001), (-.004, .017), (.003, .015), (.004, .009), (-.002, .008)], STEEL, 14, 'Z', (sd * .108, -.4 + k * .085 + .012, .512 + k * .031)) for k in range(5) for sd in (1, -1)]
    for k in range(5): y, z = -.4 + k * .085, .515 + k * .032; fr += [tube([(-.1, y, z), (0, y - .02, z + .032), (.1, y + .03, z + .012)], .011, PLAST, 8), tube([(.1, y, z), (0, y - .02, z + .036), (-.1, y + .03, z + .012)], .011, PLAST, 8)]
    fr += [block((0, y, .165), (.26, .16, .05), DARKM, .012) for y in (-.5, .5)] + [tube([(-.32, y, .11), (.32, y, .11)], .016, STEEL, 10, bend=0) for y in (-.5, .5)] + [block((0, y, .125), (.36, .06, .05), DARKM, .014) for y in (-.5, .5)] + [lathe([(-.95, .0001), (-.95, .06), (-.93, .075), (-.86, .07), (-.84, .03), (-.78, .025)], RED, 24, 'Y', (0, 0, .17)), block((0, .685, .6), (.08, .02, .04), LAMP, .008)]
    node('body', fr); W = mat('urethane4', '#f0b429', .4)
    for y, q in ((-.5, 'F'), (.5, 'B')):
        for s, n in ((1, 'L'), (-1, 'R')): node(f'w{q}{n}', wheel(.11, .12, W, PAINT2, STEEL, at=(s * .31, y, .11), rimR=.055, seg=34), (s * .31, y, .11))
    A.update(hips=(0, .37, .81), gripL=(.17, .03, 1.045), gripR=(-.17, .03, 1.045), footL=(.15, -.3, .64), footR=(-.15, -.3, .64), hands='body', lean=.0)
    # handlebar on a stem out of the laces, high enough for the knees
    N['body'].data.update(); node('bar', [tube([(0, -.13, .58), (0, -.06, .8), (0, .01, 1.0)], .017, CHROME, 14), tube([(-.24, .05, 1.045), (-.14, .03, 1.045), (0, .015, 1.03), (.14, .03, 1.045), (.24, .05, 1.045)], .0125, CHROME, 12), block((0, .012, 1.02), (.06, .045, .05), DARKM, .01)] + [tube([(sd * .115, .028, 1.043), (sd * .24, .05, 1.045)], .0165, RUB, 12, bend=0) for sd in (1, -1)])
globals()[ID](); g = lambda p: [round(float(p[0]), 4), round(float(p[2]), 4), round(float(-p[1]), 4)]
json.dump({k: g(v) if isinstance(v, tuple) else v for k, v in A.items()} | {'wheels': {n: {'r': None, 'at': g(o.location)} for n, o in N.items() if n[0] in 'wc'}}, open(f'{RAW}/{ID}.json', 'w'))
bpy.context.view_layer.update(); corners(list(N.values())); export('toy_' + ID, list(N.values())); slim('toy_' + ID); preview(f'{RAW}/{ID}', (0, 0, .4), 3.7 if ID != 'chair' else 3.4, ((38, 16), (205, 26)), (640, 480))
