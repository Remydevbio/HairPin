"""The ten vehicles. blender -b -P tools/blender/toys.py -- <id>   Writes public/assets/models/toy_<id>.glb and .cache/toys/<id>.json (seat, hands, feet)."""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kitlib import *
ID = sys.argv[sys.argv.index('--') + 1]; reset(); PI = math.pi
PAINT, PAINT2 = mat('paint', '#d9480f', .32), mat('paint2', '#f2efe6', .35); BLACK = mat('black', '#141416', .55); RUB = mat('rubber', '#1b1b1c', .88); STEEL = mat('steel', '#b9bdc2', .3, .95); DARKM = mat('darkmetal', '#3a3d42', .42, .85); ALU = mat('alu', '#cfd3d6', .38, .9); PLAST = mat('plastic', '#e9e6dc', .5); SEAT = mat('seat', '#232427', .78); RED = mat('red', '#b3160f', .4); BRASS = mat('brass', '#c99a3f', .3, .95); WOOD = mat('wood', '#a9743f', .6); LAMP = mat('lamp', '#ff2a14', .4, 0, 2.5); CHROME = mat('chrome', '#e6e9ec', .12, 1)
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
def bucket(c, w=.4, d=.4, h=.42, m=BLACK, pad=SEAT, back=.32, t=.02):
    """Moulded racing seat."""
    x, y, z = c; rows = []; prof = [(-d * .62, .05, .62), (-d * .45, .015, .8), (-d * .1, 0, .94), (d * .2, .012, 1), (d * .4, .07, 1), (d * .52, h * .4, .98), (d * .52 + back * h * .5, h * .72, .92), (d * .52 + back * h * .78, h * .94, .86), (d * .52 + back * h * .84, h, .74)]
    for py, pz, k in prof:
        r = []
        for i in range(15): u = i / 14 * 2 - 1; lift = abs(u) ** 3.2 * (.13 if pz < h * .5 else -.012 if pz < h * .8 else -.05); fwd = abs(u) ** 3 * (.1 if pz > h * .2 else 0); r.append((x + u * w / 2 * k * (1 - .06 * abs(u) ** 6), y + py - fwd, z + pz + lift))
        rows.append(r)
    shell = solid(loft(rows, m, cap=False, closed=False, smooth=80), t); o = [shell, cushion((x, y - d * .06, z + .035), (w * .66, d * .72, .05), pad, .5, 6), cushion((x, y + d * .47, z + h * .56), (w * .62, .05, h * .62), pad, .5, 6, (-back * .75, 0, 0))]; return o
def steering(c, r=.13, tilt=.9, m=BLACK):
    """Wheel tilted back towards the driver; c is its centre."""
    o = [tube([(math.cos(a) * r, math.sin(a) * r * (1 if math.sin(a) > -.7 else .86), 0) for a in (k / 28 * 2 * PI for k in range(28))], .0135, RUB, 10, bend=0, closed=True)] + [block((math.cos(a) * r * .5, math.sin(a) * r * .5, -.004), (r, .026, .006), ALU, .002, (0, 0, a)) for a in (0, PI, -PI / 2)] + [lathe([(-.02, .0001), (-.02, .035), (.006, .035), (.012, .028), (.012, .0001)], m, 20, 'Z')]
    for q in o: q.data.transform(Matrix.Translation(c) @ Matrix.Rotation(-tilt, 4, 'X'))
    return o

def trike():
    f, r = -.62, .44; Rf, Rr = .254, .137
    node('wF', wheel(Rf, .056, RUB, PAINT2, STEEL, 'knob', 20, Rf * .8, 44, (0, f, Rf)), (0, f, Rf))
    for s, n in ((1, 'L'), (-1, 'R')): node('wB' + n, wheel(Rr, .2, mat('sleeve', '#26272a', .38), PAINT, STEEL, 'slick', at=(s * .36, r, Rr), rimR=.082), (s * .36, r, Rr))
    H, B = Vector((0, f + .235, .62)), Vector((0, f + .19, .47)); st = [tube([(s * .062, f, Rf), (s * .062, f + .1, .42), (s * .05, f + .168, .55)], .0155, PAINT, 12, bend=4) for s in (1, -1)] + [block((0, f + .168, .552), (.15, .055, .03), PAINT, .01, (-.3, 0, 0)), tube([(0, f + .155, .5), (0, f + .245, .7)], .02, DARKM, 14, bend=0), block((0, f + .252, .705), (.07, .07, .045), BLACK, .012, (-.3, 0, 0))]
    st += [tube([(-.36, f + .42, .72), (-.27, f + .39, .73), (-.2, f + .33, .77), (-.1, f + .26, .72), (.1, f + .26, .72), (.2, f + .33, .77), (.27, f + .39, .73), (.36, f + .42, .72)], .0115, CHROME, 12), tube([(-.15, f + .29, .745), (.15, f + .29, .745)], .008, CHROME, 10, bend=0)] + [tube([(s * .25, f + .382, .733), (s * .37, f + .424, .719)], .0175, RUB, 14, bend=0) for s in (1, -1)]
    st += [tube([(s * .07, f, Rf), (s * .2, f, Rf)], .017, ALU, 12, bend=0) for s in (1, -1)] + [lathe([(s * .195, .0001), (s * .195, .021), (s * .2, .021), (s * .2, .0001)], DARKM, 12, at=(0, f, Rf)) for s in (1, -1)] + [tube([(.27, f + .35, .725), (.32, f + .355, .71)], .005, DARKM, 6, bend=0), block((0, f + .225, .74), (.17, .012, .15), PAINT2, .02, (-.35, 0, 0))]
    node('steer', st, (0, f + .19, .52))
    fr = [tube([(0, f + .175, .5), (0, f + .24, .63)], .027, PAINT, 16, bend=0), tube([(0, f + .21, .57), (0, f + .36, .42), (0, -.02, .2), (0, .2, .155), (0, .4, .15)], .024, PAINT, 14), tube([(0, f + .19, .52), (0, f + .3, .36), (0, -.06, .13), (0, .12, .12)], .017, PAINT, 12), tube([(-.24, r, Rr), (.24, r, Rr)], .016, STEEL, 12, bend=0), tube([(-.2, .16, .15), (-.2, .3, .15), (-.13, r, Rr), (.13, r, Rr), (.2, .3, .15), (.2, .16, .15)], .015, PAINT, 12, bend=4), tube([(-.2, .16, .15), (.2, .16, .15)], .015, PAINT, 12, bend=0)] + [tube([(s * .17, .34, .16), (s * .15, .42, .34)], .01, PAINT, 8, bend=0) for s in (1, -1)]
    fr += bucket((0, .2, .19), .4, .38, .36) + [block((s * .225, r, Rr), (.02, .07, .07), DARKM, .01) for s in (1, -1)] + [lathe([(s * .11, .03), (s * .11, .07), (s * .114, .07), (s * .114, .03)], STEEL, 28, at=(0, r, Rr)) for s in (1,)] + [tube([(-.12, .585, .3), (.12, .585, .3)], .009, PAINT, 8, bend=0), block((0, .59, .26), (.05, .012, .035), LAMP, .006)] + [tube([(s * .12, .42, .16), (s * .12, .585, .3)], .009, PAINT, 8, bend=0) for s in (1, -1)]
    node('body', fr); A.update(hips=(0, .17, .3), gripL=(.31, f + .403, .727), gripR=(-.31, f + .403, .727), footL=(.15, f + .07, Rf + .1), footR=(-.15, f + .07, Rf + .1), hands='steer', feet='steer', lean=-.12, turn=.45)
def kart():
    f, r = -.45, .42; Rf = .135
    for s, n in ((1, 'L'), (-1, 'R')):
        node('wF' + n, wheel(Rf, .13, RUB, PAINT2, STEEL, 'slick', at=(s * .4, f, Rf), rimR=.075), (s * .4, f, Rf)); node('cB' + n, caster((s * .32, r, .2), .068, .05, .06, DARKM, mat('urethane', '#e2a51b', .45)), (s * .32, r, .2))
    pts = lambda s: [(s * .2, -.66, .1), (s * .23, -.45, .085), (s * .2, -.2, .085), (s * .27, .1, .09), (s * .32, .36, .2), (s * .32, .5, .21)]; fr = [tube(pts(s), .0155, PAINT, 12) for s in (1, -1)] + [tube([(-.32, .46, .21), (.32, .46, .21)], .0155, PAINT, 12, bend=0), tube([(-.24, .02, .088), (.24, .02, .088)], .0145, PAINT, 12, bend=0), tube([(-.34, f, Rf), (.34, f, Rf)], .013, STEEL, 12, bend=0), block((0, -.38, .078), (.4, .5, .008), ALU, .003)]
    nose = loft([sring(0, y, z, a, b, 3.2) for y, z, a, b in ((-.76, .125, .2, .03), (-.745, .13, .27, .055), (-.69, .14, .31, .07), (-.62, .155, .31, .062), (-.56, .165, .27, .035))], PAINT, smooth=70); fr += [nose, block((0, -.772, .14), (.12, .006, .06), PAINT2, .002)]
    fr += [loft([sring(s * .41, y, .13, a, b, 3) for y, a, b in ((-.27, .03, .035), (-.24, .065, .06), (.0, .075, .068), (.2, .065, .06), (.24, .03, .035))], PAINT, smooth=70) for s in (1, -1)] + [tube([(s * .24, -.15, .1), (s * .4, -.15, .13)], .011, DARKM, 8, bend=0) for s in (1, -1)] + [tube([(s * .24, .15, .1), (s * .4, .15, .13)], .011, DARKM, 8, bend=0) for s in (1, -1)]
    fr += bucket((0, .17, .115), .4, .4, .44) + [tube([(-.32, .56, .24), (-.28, .6, .25), (.28, .6, .25), (.32, .56, .24)], .013, BLACK, 10), tube([(0, -.42, .1), (0, -.22, .36)], .012, STEEL, 10, bend=0), block((0, -.55, .27), (.2, .012, .17), PAINT2, .03, (.6, 0, 0))] + [tube([(s * .32, .5, .21), (s * .3, .59, .25)], .012, PAINT, 8, bend=0) for s in (1, -1)] + [tube([(s * .1, -.56, .1), (s * .1, -.55, .24)], .007, DARKM, 8, bend=0) for s in (1, -1)] + [block((s * .1, -.545, .24), (.07, .014, .09), ALU, .006, (.35, 0, 0)) for s in (1, -1)]
    fr += [block((s * .2, .605, .255), (.09, .012, .03), LAMP, .006) for s in (1, -1)]; node('body', fr); node('steer', steering((0, -.215, .4), .135, .75), (0, -.215, .4)); A.update(hips=(0, .13, .22), gripL=(.13, -.215, .41), gripR=(-.13, -.215, .41), footL=(.1, -.45, .23), footR=(-.1, -.45, .23), hands='steer', wheel=True, lean=-.22, turn=1.6, toe=1.0)
def soapbox():
    f, r, R = -.72, .62, .2
    for y, q in ((f, 'F'), (r, 'B')):
        for s, n in ((1, 'L'), (-1, 'R')):
            w = wheel(R, .045, RUB, PAINT2, STEEL, 'slick', at=(s * .46, y, R), rimR=.165) + [lathe([(s * .024, .16), (s * .034, .1), (s * .038, .0001)], PAINT2, 36, at=(s * .46, y, R), smooth=60)]; node(f'w{q}{n}', w, (s * .46, y, R))
    prof = [(-1.06, .2, .015, .02), (-1.04, .2, .07, .055), (-.95, .205, .14, .09), (-.75, .225, .21, .125), (-.45, .255, .265, .165), (-.1, .285, .29, .2), (.25, .305, .285, .225), (.5, .315, .25, .22), (.75, .315, .18, .18), (.95, .31, .085, .115), (1.04, .31, .012, .05)]
    body = loft([sring(0, y, z, a, b, 2.7, 44) for y, z, a, b in prof], PAINT, smooth=75); inner = loft([sring(0, y, z, a, b, 2.7, 44) for y, z, a, b in ((-.6, .27, .17, .09), (-.4, .27, .22, .12), (-.1, .29, .255, .165), (.25, .31, .25, .185), (.42, .32, .2, .15))], BLACK, smooth=75)
    hole = loft([sring(0, .0, z, .215, .34, 2.6, 40, 'XY') for z in (.155, .8)], BLACK); hole2 = copy(hole, 'h2'); body = cut(body, hole); inner = cut(inner, hole2); inner.data.flip_normals(); rim = tube([(p[0], p[1], .285 + math.sqrt(max(0, 1 - (abs(p[0]) / .29) ** 2.7)) ** 1 * 0 + (.2 * (1 - (abs(p[0]) / .29) ** 2.7) ** (1 / 2.7)) + p[1] * .055) for p in sring(0, 0, 0, .217, .343, 2.6, 40, 'XY')], .014, SEAT, 10, closed=True, bend=0)
    fr = [body, inner, rim] + [tube([(-.45, y, R), (.45, y, R)], .012, STEEL, 10, bend=0) for y in (f, r)] + [loft([sring(s * .32, y0, R, .15, .012, 2, 16) for y0 in ()], PAINT) for s in ()] + [block((s * .34, y, R), (.2, .07, .016), DARKM, .006) for s in (1, -1) for y in (f, r)]
    fr += [lathe([(-.004, .0001), (-.004, .095), (.004, .095), (.004, .0001)], PAINT2, 32, at=(s * .288, .5, .33)) for s in ()] + [loft([[(x * k, y + .02 * (1 - k), z) for x, y, z in ((-.17, -.3, .46), (-.09, -.36, .475), (0, -.38, .48), (.09, -.36, .475), (.17, -.3, .46))], [(x * k, y + .07, z + .12) for x, y, z in ((-.15, -.3, .46), (-.08, -.35, .475), (0, -.365, .48), (.08, -.35, .475), (.15, -.3, .46))]], mat('screen', '#3a4650', .08), cap=False, closed=False) for k in (1,)] + [cushion((0, .38, .52), (.24, .1, .2), SEAT, .55, 6), loft([[(-.012, .5, .5), (.012, .5, .5), (.012, .98, .4), (-.012, .98, .4)], [(-.008, .72, .78), (.008, .72, .78), (.008, .98, .74), (-.008, .98, .74)]], PAINT2), block((0, 1.045, .31), (.03, .02, .05), LAMP, .006)]
    for y, z, a, b in ((-.86, .213, .18, .11), (-.82, .217, .192, .116)): pass
    stripe = loft([[(x, y, z) for x, z in [(-.06, zz(a, b, .06) + zc), (0, zz(a, b, 0) + zc), (.06, zz(a, b, .06) + zc)]] for y, zc, a, b in prof[1:5]], PAINT2, cap=False, closed=False); fr.append(stripe); node('body', fr); node('steer', steering((0, -.17, .43), .12, .95), (0, -.17, .43)); A.update(hips=(0, .2, .2), gripL=(.115, -.17, .44), gripR=(-.115, -.17, .44), footL=(.09, -.56, .22), footR=(-.09, -.56, .22), hands='steer', wheel=True, lean=-.3, turn=1.3)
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
    fr = [tube([(s * .24, front + .02, .13), (s * .245, .0, .16), (s * .27, .36, .15), (s * .285, .47, .3), (s * .29, .47, .7), (s * .29, .55, .93)], .013, t, 12) for s in (1, -1)] + [tube([(-.24, front + .02, .13), (.24, front + .02, .13)], .012, t, 10, bend=0), tube([(-.275, .4, .16), (.275, .4, .16)], .012, t, 10, bend=0), tube([(-.31, .555, .935), (.31, .555, .935)], .019, PAINT, 14, bend=0), block((0, .557, .937), (.22, .03, .05), PAINT2, .008)] + [tube([(s * .235, -.3, .14), (s * .225, -.36, .4)], .009, t, 8, bend=0) for s in (1, -1)] + [tube([(s * .27, .3, .15), (s * .25, .3, .4)], .009, t, 8, bend=0) for s in (1, -1)]
    fr += [block((0, front - .012, .7), (.34, .008, .16), PAINT, .01, (.1, 0, 0)), block((0, front - .018, .7), (.2, .006, .07), PAINT2, .008, (.1, 0, 0)), cushion((0, .02, .43), (.38, .62, .06), PAINT, .5, 6)]
    node('body', W + fr)
    for (x, y), n in (((.24, front + .03), 'cFL'), ((-.24, front + .03), 'cFR'), ((.27, .36), 'cBL'), ((-.27, .36), 'cBR')): node(n, caster((x, y, .15), .058, .03, .045, STEEL, mat('greyrubber', '#4a4c4f', .8)), (x, y, .15))
    A.update(hips=(0, .14, .56), gripL=(.2, front - .0, top + .006), gripR=(-.2, front - .0, top + .006), footL=(.12, -.23, .54), footR=(-.12, -.23, .54), hands='body', lean=.28)
def chair():
    fr = [lathe([(.1, .0001), (.1, .045), (.135, .05), (.15, .036), (.27, .032), (.27, .02), (.4, .02), (.4, .0001)], DARKM, 22, 'Z')]; st = []
    for k in range(5): a = k / 5 * 2 * PI + .314; c, s = math.sin(a), -math.cos(a); st.append(loft([[(c * d + s * w, s * d - c * w, z + h), (c * d - s * w, s * d + c * w, z + h), (c * d - s * w * .8, s * d + c * w * .8, z - h), (c * d + s * w * .8, s * d - c * w * .8, z - h)] for d, z, w, h in ((.03, .125, .032, .025), (.17, .118, .026, .02), (.3, .1, .02, .014), (.335, .096, .018, .01))], ALU, smooth=50)); node(f'c{k}', caster((c * .315, s * .315, .098), .04, .045, .028, BLACK, BLACK), (c * .315, s * .315, .098))
    node('base', fr + st); up = [block((0, .02, .415), (.24, .3, .035), BLACK, .012), cushion((0, -.01, .47), (.5, .5, .1), PAINT, .45, 10, None, .15), cushion((0, .235, .81), (.46, .09, .56), PAINT, .45, 10, (-.2, 0, 0)), loft([[(x, y + .0, z) for x, y, z in ((-.035, .0, .4), (.035, .0, .4), (.035, .03, .4), (-.035, .03, .4))], [(x, y, z) for x, y, z in ((-.035, .27, .42), (.035, .27, .42), (.035, .25, .455), (-.035, .25, .455))], [(x, y, z) for x, y, z in ((-.035, .34, .75), (.035, .34, .75), (.035, .3, .75), (-.035, .3, .75))]], BLACK), cushion((0, .335, 1.16), (.27, .075, .13), PAINT, .5, 8, (-.2, 0, 0))]
    up += [tube([(-.055, .3, 1.02), (-.055, .345, 1.16)], .008, STEEL, 8, bend=0), tube([(.055, .3, 1.02), (.055, .345, 1.16)], .008, STEEL, 8, bend=0)]
    for s in (1, -1): up += [tube([(s * .18, .02, .42), (s * .29, .02, .44), (s * .3, .02, .52), (s * .3, .02, .66)], .016, BLACK, 12), cushion((s * .3, -.02, .685), (.075, .28, .035), SEAT, .5, 6)]
    up.append(tube([(.12, .0, .4), (.26, -.03, .385)], .007, BLACK, 8, bend=0)); node('body', up); A.update(hips=(0, .06, .6), gripL=(.3, -.12, .725), gripR=(-.3, -.12, .725), footL=(.14, -.62, .44), footR=(-.14, -.62, .44), hands='body', lean=-.12, toe=.5)
def tub():
    E = mat('enamel', '#f4f2ea', .12); prof = [(.62, .24, .15), (.78, .27, .17), (.9, .4, .3), (.95, .52, .42), (.985, .575, .5), (1.03, .59, .55), (1.055, .6, .57), (1.05, .61, .585), (1.02, .61, .59), (.985, .6, .575), (.95, .585, .55), (.92, .5, .42), (.86, .37, .28), (.74, .27, .2), (.4, .25, .185), (.02, .25, .185)]
    def ring(k, zf, zh): return [((1 if True else 1) * k * .41 * math.copysign(abs(math.cos(t)) ** .86, math.cos(t)), .03 + k * .79 * math.copysign(abs(math.sin(t)) ** .8, math.sin(t)), zf + (.22 * max(0, math.sin(t)) ** 2.2 * max(0, (zf - .3) / .3))) for t in (j / 48 * 2 * PI for j in range(48))]
    outer = loft([ring(k, z, 0) for k, z, _ in prof[:7]], PAINT, cap=False, smooth=80); innr = loft([ring(k, z, 0) for k, z, _ in prof[6:]], E, cap=False, smooth=80); fr = [outer, innr]
    for x in (1, -1):
        for y in (-.48, .52): fr += [loft([sring(x * (.24 + d), y, z, a, b, 2, 14) for d, z, a, b in ()], BRASS)] if False else [tube([(x * .22, y, .3), (x * .31, y, .29), (x * .33, y, .22), (x * .29, y, .165)], lambda t: .036 - .018 * t, BRASS, 12)]
    for (x, y), n in (((.29, -.48), 'cFL'), ((-.29, -.48), 'cFR'), ((.29, .52), 'cBL'), ((-.29, .52), 'cBR')): node(n, caster((x, y, .17), .066, .042, .05, BRASS, RUB), (x, y, .17))
    y0 = -.7; fr += [tube([(s * .08, y0 + .0, .56), (s * .08, y0 - .0, .72)], .013, BRASS, 12, bend=0) for s in (1, -1)] + [tube([(0, y0, .56), (0, y0, .8), (0, y0 + .05, .87), (0, y0 + .13, .86), (0, y0 + .16, .79)], .017, BRASS, 14), tube([(-.08, y0, .7), (.08, y0, .7)], .012, BRASS, 10, bend=0)]
    for s in (1, -1): fr += [tube([(s * .08 + math.cos(a) * .042, y0 + math.sin(a) * .042, .735), (s * .08 - math.cos(a) * .042, y0 - math.sin(a) * .042, .735)], .008, PLAST, 8, bend=0) for a in (.3, .3 + PI / 2)]
    D = Field((-.09, -.09, -.02), (.09, .1, .17), .004); D.add(*ell((0, .01, .035), (.05, .068, .042)), id=0, k=.01); D.add(*ell((0, -.03, .1), (.034, .036, .034)), id=0, k=.018); D.add(*ell((0, .075, .06), (.02, .025, .012)), id=0, k=.02); D.add(*ell((0, -.068, .094), (.017, .02, .007)), id=1, k=.004); [D.add(*ell((s * .017, -.058, .112), (.006, .006, .007)), id=2, k=.001) for s in (1, -1)]
    duck = decimate(paintf(D, 'duck', [mat('duck', '#ffc400', .3), mat('beak', '#e8590c', .4), BLACK]), 900); move(duck, (.13, -.72, .63)); fr.append(duck); fr += [cushion((0, .55, .5), (.4, .1, .2), PAINT2, .5, 6, (-.35, 0, 0)), block((0, .885, .6), (.1, .02, .04), LAMP, .008, (.2, 0, 0))]
    node('body', fr); A.update(hips=(0, .3, .36), gripL=(.4, -.06, .625), gripR=(-.4, -.06, .625), footL=(.14, -.42, .46), footR=(-.14, -.42, .46), hands='body', lean=-.3, toe=.9)
def paintf(F, name, mats):
    o = F.mesh(name, mats); c = np.empty(len(o.data.polygons) * 3, np.float32); o.data.polygons.foreach_get('center', c); o.data.polygons.foreach_set('material_index', F.ids_at(c.reshape(-1, 3)).astype(np.int32)); return o
def luge():
    zb = .13; fr = [loft([[(-a, y, z), (a, y, z), (a, y, z + .012), (-a, y, z + .012)] for y, a, z in ((-.62, .1, zb + .02), (-.5, .13, zb), (.1, .15, zb - .012), (.52, .19, zb), (.72, .2, zb + .02))], ALU, smooth=30)] + [cushion((0, .26, zb + .03), (.36, .8, .045), SEAT, .5, 8), cushion((0, .82, zb + .1), (.3, .2, .07), PAINT, .5, 6, (.35, 0, 0))]
    fr += [tube([(s * .13, -.5, zb), (s * .13, -.9, zb + .05), (s * .11, -1.06, zb + .06)], .014, ALU, 10) for s in (1, -1)] + [tube([(-.26, -.9, zb + .06), (.26, -.9, zb + .06)], .015, STEEL, 12, bend=0)] + [tube([(s * .2, -.9, zb + .06), (s * .27, -.9, zb + .06)], .022, RUB, 12, bend=0) for s in (1, -1)] + [tube([(s * .17, .12, zb), (s * .28, .1, zb + .02), (s * .3, .1, zb + .06), (s * .3, -.02, zb + .065)], .012, STEEL, 10) for s in (1, -1)] + [tube([(s * .3, .06, zb + .065), (s * .3, -.05, zb + .065)], .018, RUB, 12, bend=0) for s in (1, -1)]
    nose = loft([sring(0, y, z, a, b, 2.6, 28) for y, z, a, b in ((-1.14, .14, .03, .02), (-1.12, .145, .11, .05), (-1.02, .165, .17, .075), (-.86, .19, .2, .085), (-.72, .2, .2, .07))], PAINT, cap=False, smooth=80); cutb = block((0, -.75, .1), (.8, .9, .14), BLACK, 0); fr += [solid(nose, .008), block((0, .93, zb + .09), (.3, .02, .06), PAINT2, .008), block((.1, .943, zb + .09), (.05, .012, .03), LAMP, .004), block((-.1, .943, zb + .09), (.05, .012, .03), LAMP, .004), tube([(-.18, .72, zb + .02), (-.18, .93, zb + .06), (.18, .93, zb + .06), (.18, .72, zb + .02)], .012, ALU, 10, bend=4)]; bpy.data.objects.remove(cutb)
    fr += [block((0, y, zb - .02), (.07, .1, .02), DARKM, .005) for y in (-.52, .56)] + [tube([(-.17, y, .062), (.17, y, .062)], .009, STEEL, 8, bend=0) for y in (-.52, .56)] + [block((0, y, .075), (.2, .035, .028), DARKM, .008) for y in (-.52, .56)]
    node('body', fr)
    for y, q in ((-.52, 'F'), (.56, 'B')):
        for s, n in ((1, 'L'), (-1, 'R')): node(f'w{q}{n}', wheel(.055, .065, mat('urethane2', '#e8e23a', .4), PLAST, STEEL, at=(s * .19, y, .055), rimR=.028, seg=28), (s * .19, y, .055))
    A.update(hips=(0, .1, .24), gripL=(.3, .0, zb + .07), gripR=(-.3, .0, zb + .07), footL=(.12, -.76, .27), footR=(-.12, -.76, .27), hands='body', lean=-1.18, toe=1.5)
def sofa():
    F = Field((-.82, -.52, .1), (.82, .5, .98), .0085); rnd = np.random.default_rng(3); K = rnd.normal(size=(7, 3)) * 14; Q = rnd.uniform(0, 6, 7); folds = lambda p: sum(np.sin(p @ k.astype(np.float32) + q) for k, q in zip(K, Q)) / 7
    F.add(*rbox((0, .03, .24), (.74, .42, .09), .03), id=0, k=.005)
    for s in (1, -1): F.add(*rbox((s * .66, -.0, .4), (.1, .44, .2), .085), id=0, k=.004); F.add(*rbox((s * .275, -.06, .395), (.27, .38, .075), .06), id=0, k=.0015); F.add(*rbox((s * .275, .28, .68), (.27, .11, .22), .1, np.array([[1, 0, 0], [0, .966, .259], [0, -.259, .966]])), id=0, k=.0015)
    F.add(*rbox((0, .39, .55), (.74, .08, .3), .07), id=0, k=.004); F.warp(lambda p, i: (folds(p) * .0045 + .002 * np.sin(folds(p) * 7)) * np.clip((p[..., 2] - .22) / .15, 0, 1), F.lo, F.lo + (F.n - 1) * F.vox); o = decimate(paintf(F, 'sofa', [PAINT]), 7600); fr = [o]
    for s in (1, -1): fr += [cushion((s * .46, .1, .62), (.34, .12, .33), PAINT2, .55, 8, (-.45, 0, s * -.35))]
    fr += [block((s * .5, y, .13), (.12, .12, .05), WOOD, .01) for s in (1, -1) for y in (-.3, .33)] + [tube([(-.5, -.3, .13), (.5, -.3, .13)], .012, DARKM, 8, bend=0), tube([(-.5, .33, .13), (.5, .33, .13)], .012, DARKM, 8, bend=0), tube([(0, -.44, .2), (0, -.52, .5), (0, -.44, .66)], .014, STEEL, 10)] + [block((s * .6, .475, .45), (.12, .012, .04), LAMP, .006) for s in (1, -1)]
    node('body', fr); node('steer', steering((0, -.42, .7), .14, .7), (0, -.42, .7))
    for y, q in ((-.3, 'F'), (.33, 'B')):
        for s, n in ((1, 'L'), (-1, 'R')): node(f'c{q}{n}', caster((s * .6, y, .16), .06, .045, .045, STEEL, mat('urethane3', '#d9d4c7', .5)), (s * .6, y, .16))
    A.update(hips=(0, .06, .56), gripL=(.135, -.42, .71), gripR=(-.135, -.42, .71), footL=(.16, -.58, .3), footR=(-.16, -.58, .3), hands='steer', wheel=True, lean=-.16, turn=1.4)
def donut():
    n, m = 64, 26; v, f, mi = [], [], []
    for i in range(n):
        a = i / n * 2 * PI; pinch = 1 - .03 * (abs(math.sin(a * 6)) < .12)
        for j in range(m): b = j / m * 2 * PI; r = .185 * pinch; x = .42 + r * 1.02 * math.cos(b); z = .165 + r * .9 * math.sin(b); z = max(z, .012 + .01 * math.cos(b)); v.append((x * math.cos(a), x * math.sin(a), z))
    for i in range(n):
        for j in range(m): f.append((i * m + j, ((i + 1) % n) * m + j, ((i + 1) % n) * m + (j + 1) % m, i * m + (j + 1) % m)); mi.append(1 if (i // 8) % 2 and 0 <= j < m // 2 else 0)
    me = bpy.data.meshes.new('ring'); me.from_pydata(v, [], f); me.update(); ring = link(bpy.data.objects.new('ring', me)); me.materials.append(PAINT); me.materials.append(PAINT2); me.polygons.foreach_set('material_index', mi); shade(ring, 180); bpy.context.view_layer.objects.active = ring
    fr = [ring, lathe([(.075, .0001), (.07, .16), (.1, .26), (.13, .3)], SEAT, 48, 'Z', smooth=80)] + [tube([(s * .42, -.13, .325), (s * .43, -.1, .375), (s * .43, .04, .375), (s * .42, .07, .325)], .013, RUB, 10) for s in (1, -1)] + [block((s * .42, y, .33), (.07, .06, .012), BLACK, .004) for s in (1, -1) for y in (-.13, .07)] + [tube([(0, -.6, .2), (0, -.66, .22), (0, -.6, .26)], .009, RUB, 8)]
    node('body', fr); A.update(hips=(0, .12, .27), gripL=(.43, -.03, .385), gripR=(-.43, -.03, .385), footL=(.17, -.62, .43), footR=(-.17, -.62, .43), hands='body', lean=-.42, toe=.9)
def skate():
    F = Field((-.36, -.92, .14), (.36, .86, 1.0), .0085); SH, SO, ST = 0, 1, 2
    F.add(*ell((0, -.52, .36), (.27, .32, .17)), id=SH, k=.02); F.add(*ell((0, -.15, .43), (.24, .42, .22)), id=SH, k=.09); F.add(*ell((0, .42, .42), (.225, .33, .24)), id=SH, k=.09); F.add(*caps((0, .36, .5), (0, .42, .86), .235, .25), id=SH, k=.08); F.add(*rbox((0, -.06, .225), (.27, .8, .045), .045), id=SO, k=.012); F.add(*rbox((0, .5, .25), (.235, .27, .075), .04), id=SO, k=.01)
    F.add(lambda p: .52 - p[..., 2] + 0 * p[..., 0] - .0, F.lo, F.lo, id=SH) if False else None; F.add(*caps((0, .36, .55), (0, .44, 1.1), .19, .215), id=3, k=.012, sub=True); F.add(*rbox((0, .4, .95), (.5, .6, .18), .01), id=3, k=.012, sub=True); F.add(*rbox((0, .1, .74), (.15, .2, .26), .1, np.array([[1, 0, 0], [0, .92, -.39], [0, .39, .92]])), id=3, k=.04, sub=True); F.add(*tor((0, .395, .765), .234, .026, 2), id=ST, k=.004)
    # toe cap and stripes are painted in the game
    fr = [decimate(paintf(F, 'shoe', [mat('shoe', '#d9480f', .42), mat('sole', '#2a2623', .7), PAINT2, SEAT]), 7000)]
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
export('toy_' + ID, list(N.values())); preview(f'{RAW}/{ID}', (0, 0, .4), 3.7 if ID != 'chair' else 3.4, ((38, 16), (205, 26)), (640, 480))
