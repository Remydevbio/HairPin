"""The rider: riding suit with folds, gloves, boots and a full-face helmet, on a 15-bone skeleton. blender -b -P tools/blender/rider.py"""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kitlib import *
reset(); V = lambda *a: np.array(a, np.float32)
nrm = lambda v: v / np.linalg.norm(v)
# joints of the rest pose: seated, arms forward, knees bent
J = dict(hips=V(0, 0, 0), chest=V(0, -.03, .2), neck=V(0, -.055, .5), head=V(0, -.07, .575))
for s, n in ((1, 'L'), (-1, 'R')):
    sh = V(s * .185, -.045, .435); el = sh + .285 * nrm(V(s * .28, -.55, -.62)); wr = el + .255 * nrm(V(-s * .16, -.93, .12)); J['arm' + n] = sh; J['fore' + n] = el; J['hand' + n] = wr; J['grip' + n] = wr + .085 * nrm(V(-s * .08, -.98, .02))
    hp = V(s * .095, -.02, -.02); kn = hp + .43 * nrm(V(s * .2, -.95, .2)); an = kn + .42 * nrm(V(s * .02, -.62, -.78)); J['thigh' + n] = hp; J['shin' + n] = kn; J['foot' + n] = an; J['toe' + n] = an + .16 * nrm(V(s * .06, -.93, .3))
JERSEY, PANTS, DARK, SOLE, STRIPE, SHELL, VISOR = range(7)
F = Field((-.46, -1.02, -.42), (.46, .26, .62), .0052)
add = lambda prim, id, k=.03, **o: F.add(*prim, id=id, k=k, **o)
add(ell((0, .005, -.01), (.165, .125, .115)), PANTS); add(caps((0, 0, .02), (0, -.02, .16), .128, .13), JERSEY, .05); add(ell((0, -.03, .3), (.178, .122, .19)), JERSEY, .05); add(ell((0, .02, .36), (.165, .1, .14)), JERSEY, .05); add(caps((-.13, -.035, .43), (.13, -.035, .43), .07), JERSEY, .05); add(caps(J['neck'] - V(0, 0, .06), J['neck'] + V(0, -.005, .05), .064, .058), DARK, .025)
for s, n in ((1, 'L'), (-1, 'R')):
    a, e, w, g = (J[k + n] for k in ('arm', 'fore', 'hand', 'grip')); add(ell(a + V(0, 0, .004), (.074, .07, .072)), JERSEY, .045); add(caps(a, e, .062, .051), JERSEY, .035); add(caps(e, e + (w - e) * .86, .052, .042), JERSEY, .03); add(ell(e + V(s * .012, .012, -.006), (.048, .048, .05)), JERSEY, .02)
    d = nrm(w - e); add(caps(e + (w - e) * .82, w, .043, .038), DARK, .01) # glove cuff
    x = nrm(np.cross(d, V(0, 0, 1))); u = np.cross(x, d); R = np.stack([x, d, u], 1); add(rbox(w + d * .05 + u * .004, (.043, .043, .022), .018, R), DARK, .018)
    for i in range(4): # fingers wrapped round a bar
        o = w + d * .083 + x * (i - 1.5) * .0215; add(caps(o, o + d * .022 - u * .012, .0125), DARK, .006); add(caps(o + d * .022 - u * .012, o + d * .008 - u * .044, .012), DARK, .006); add(caps(o + d * .008 - u * .044, o - d * .018 - u * .04, .011), DARK, .006)
    add(caps(w + d * .03 - x * s * .035 - u * .012, w + d * .065 - x * s * .02 - u * .045, .0135), DARK, .008)
    h, k, an, t = (J[q + n] for q in ('thigh', 'shin', 'foot', 'toe')); add(caps(h, k, .1, .071), PANTS, .05); add(caps(k, k + (an - k) * .72, .07, .056), PANTS, .035); add(ell(k + V(0, -.018, .02), (.062, .05, .064)), PANTS, .025)
    dn = nrm(an - k); f = nrm(t - an); side = nrm(np.cross(f, V(0, 0, 1))); up = np.cross(side, f); B = np.stack([side, f, up], 1); add(caps(k + (an - k) * .66, an + dn * .01, .056, .05), DARK, .012); add(ell(an + f * .07 - up * .02, (.05, .115, .046), B), DARK, .035); add(ell(an - f * .035 - up * .02, (.045, .055, .05), B), DARK, .02)
    add(rbox(an + f * .06 - up * .066, (.047, .148, .014), .012, B), SOLE, .006); add(rbox(an + f * .165 - up * .035, (.038, .035, .03), .022, B), DARK, .02)
    for q in (.0, .045, .09): add(rbox(an + f * (.03 + q * .5) + up * (.028 - q * .32), (.05, .012, .008), .005, B), SOLE, .004)
# cloth: folds gather at joints and run round the limb
rnd = np.random.default_rng(4); W = rnd.normal(size=(9, 3)) * 30; PH = rnd.uniform(0, 6.28, 9)
def cloth(p, id):
    n = sum(np.sin(p @ w.astype(np.float32) + f) for w, f in zip(W, PH)) / 5; out = np.zeros(p.shape[:3], np.float32); soft = (id == JERSEY) | (id == PANTS)
    for s, m in ((1, 'L'), (-1, 'R')):
        for c, ax, r, amp in ((J['fore' + m], nrm(J['hand' + m] - J['arm' + m]), .1, .0052), (J['shin' + m], nrm(J['foot' + m] - J['thigh' + m]), .13, .0040), (J['thigh' + m], nrm(J['shin' + m]), .13, .0032), (J['arm' + m], nrm(J['fore' + m] - J['arm' + m]), .1, .0045)): q = p - c; out += amp * np.exp(-(L(q) / r) ** 2) * np.sin(q @ ax * 185 + n * 2.6)
    w = p - V(0, 0, .1); out += .0036 * np.exp(-(w[..., 2] / .1) ** 2) * np.sin(w[..., 2] * 150 + n * 3 + np.abs(p[..., 0]) * 16); out += .0012 * np.sin(n * 4.5); return out * soft
F.warp(cloth, F.lo, F.lo + (F.n - 1) * F.vox)
F.paint(lambda p, i: (i == JERSEY) & (np.abs(p[..., 2] - .32 - np.abs(p[..., 0]) * .55) < .032), (-.22, -.3, .1), (.22, .3, .56), STRIPE)
for s, n in ((1, 'L'), (-1, 'R')):
    a, e, h, k = J['arm' + n], J['fore' + n], J['thigh' + n], J['shin' + n]; F.paint(lambda p, i, a=a, e=e: (i == JERSEY) & (np.abs((p - a) @ nrm(e - a) - .15) < .022), np.minimum(a, e) - .1, np.maximum(a, e) + .1, STRIPE); F.paint(lambda p, i, h=h, k=k, s=s: (i == PANTS) & ((p[..., 0] - (h[0] + (k[0] - h[0]) * np.clip((h[1] - p[..., 1]) / (h[1] - k[1]), 0, 1))) * s > .052) & (np.abs(p[..., 2] - h[2] - .09 * np.clip((h[1] - p[..., 1]) / .4, 0, 1)) < .03), np.minimum(h, k) - .12, np.maximum(h, k) + .12, STRIPE)
hi = F.mesh('hi', []); ID = [(1, 0, 0), (0, 1, 0), (0, 0, 0), (.2, .2, .2), (0, 0, 1), (1, 1, 0), (0, 1, 1)]
def tag(o, f): c = np.empty(len(o.data.polygons) * 3, np.float32); o.data.polygons.foreach_get('center', c); show(o, ID); o.data.polygons.foreach_set('material_index', f.ids_at(c.reshape(-1, 3)).astype(np.int32)); return o
tag(hi, F); lo = decimate(copy(hi, 'lo'), 8200); print('body', len(hi.data.polygons), len(lo.data.polygons))
# helmet
H = J['head'] + V(0, -.012, .075); G = Field(H - V(.17, .2, .19), H + V(.17, .2, .19), .0024); ga = lambda prim, id, k=.02, **o: G.add(*prim, id=id, k=k, **o)
ga(ell(H + V(0, .012, .012), (.128, .152, .14)), SHELL); ga(ell(H + V(0, -.075, -.07), (.088, .092, .062)), SHELL, .06); ga(ell(H + V(0, .06, -.07), (.1, .09, .07)), SHELL, .05); ga(caps(H + V(-.03, .02, .148), H + V(-.026, .13, .1), .012, .016), SHELL, .02); ga(caps(H + V(.03, .02, .148), H + V(.026, .13, .1), .012, .016), SHELL, .02); ga(ell(H + V(0, .135, .075), (.06, .04, .022)), SHELL, .025)
low = lambda p: p[..., 2] - (H[2] - .128) ; G.add(lambda p: low(p), G.lo, G.lo + (G.n - 1) * G.vox * np.array([1, 1, .35]), sub=True, k=.008); ga(ell(H + V(0, -.0, -.16), (.088, .1, .09)), SHELL, .012, sub=True)
def eye(p): q = p - H; a = np.arctan2(q[..., 0], -q[..., 1] + .02); z = q[..., 2] - .012 + .02 * (1 - np.cos(a)); return np.maximum(np.abs(z) - .05 + .012 * np.abs(a) ** 2, (np.abs(a) - 1.28) * .13)
full = (G.lo, G.lo + (G.n - 1) * G.vox); base = G.d.copy(); s_, p_ = G.box(*full); e_ = eye(p_); G.d = np.where(e_ < .0, np.maximum(base, base + .0065 * np.clip(-e_ / .003, 0, 1)), base); G.id = np.where(e_ < -.0012, VISOR, np.where(e_ < .005, DARK, G.id)); q_ = p_ - H
slot = lambda x, z, w, h: np.maximum(np.abs(q_[..., 0] - x) - w, np.abs(q_[..., 2] - z) - h)
for x, z, w, h in ((-.034, -.082, .02, .006), (.034, -.082, .02, .006), (0, -.1, .014, .005)): m = (q_[..., 1] < -.08) & (slot(x, z, w, h) < 0); G.d = np.where(m, G.d + .006, G.d); G.id = np.where(m, DARK, G.id)
G.id = np.where((G.id == SHELL) & (q_[..., 2] < -.118), DARK, G.id); G.id = np.where((G.id == SHELL) & (np.abs(np.abs(q_[..., 0]) - .043 - .02 * np.clip(q_[..., 1] / .1, -1, 1)) < .013) & (q_[..., 2] > .02), STRIPE, G.id); G.id = np.where((G.id == SHELL) & (np.abs(q_[..., 2] + .058 + q_[..., 1] * .35) < .011) & (np.abs(q_[..., 0]) > .05), STRIPE, G.id)
hh = tag(G.mesh('hh', []), G); hl = decimate(copy(hh, 'hl'), 3600); nb = len(lo.data.vertices); print('helmet', len(hh.data.polygons), len(hl.data.polygons))
bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); hh.select_set(True); bpy.context.view_layer.objects.active = hi; bpy.ops.object.join(); bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); hl.select_set(True); bpy.context.view_layer.objects.active = lo; bpy.ops.object.join(); lo.data.materials.clear(); lo.data.materials.append(mat('rider'))
bake(hi, lo, 1024, 'rider', ids=True, cage=.008)
# skeleton and weights
arm = bpy.data.armatures.new('rig'); rig = link(bpy.data.objects.new('rig', arm)); bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT'); BONES = [('hips', None, 'hips', 'chest'), ('chest', 'hips', 'chest', 'neck'), ('head', 'chest', 'neck', 'head')]
for n in 'LR': BONES += [('arm' + n, 'chest', 'arm' + n, 'fore' + n), ('fore' + n, 'arm' + n, 'fore' + n, 'hand' + n), ('hand' + n, 'fore' + n, 'hand' + n, 'grip' + n), ('thigh' + n, 'hips', 'thigh' + n, 'shin' + n), ('shin' + n, 'thigh' + n, 'shin' + n, 'foot' + n), ('foot' + n, 'shin' + n, 'foot' + n, 'toe' + n)]
for n, p, a, b in BONES: e = arm.edit_bones.new(n); e.head = J[a].tolist(); e.tail = J[b].tolist(); e.parent = arm.edit_bones[p] if p else None
bpy.ops.object.mode_set(mode='OBJECT'); co = np.array([v.co[:] for v in lo.data.vertices], np.float32); D = []
SOFT = dict(hips=.13, chest=.15, head=.05, arm=.052, fore=.046, hand=.03, thigh=.085, shin=.06, foot=.05)
for n, p, a, b in BONES: r = SOFT[n.rstrip('LR') if n not in ('hips', 'chest', 'head') else n]; f, _, _ = caps(J[a], J[b], r); d = np.maximum(f(co), 0) + .006; d = np.where((n[-1] == 'L') & (co[:, 0] < -.005) | (n[-1] == 'R') & (co[:, 0] > .005), d + .25, d) if n[-1] in 'LR' else d; D.append(d)
D = np.array(D); w = 1 / D ** 3.4; helm = np.arange(len(co)) >= nb; w[:, helm] = 0; w[2, helm] = 1; order = np.argsort(-w, 0)[:4]; keep = np.zeros_like(w); np.put_along_axis(keep, order, np.take_along_axis(w, order, 0), 0); keep /= keep.sum(0)
for i, (n, *_r) in enumerate(BONES):
    g = lo.vertex_groups.new(name=n)
    for v in np.flatnonzero(keep[i] > .01): g.add([int(v)], float(keep[i, v]), 'REPLACE')
lo.name = 'rider'; m = lo.modifiers.new('a', 'ARMATURE'); m.object = rig; lo.parent = rig
bpy.data.objects.remove(hi); preview(f'{RAW}/rider', (0, -.35, .15), 3.4, ((40, 15), (-120, 25)))
export('rider', [rig, lo]); json.dump({k: [round(float(x), 4) for x in (v[0], v[2], -v[1])] for k, v in J.items()}, open(os.path.join(ROOT, 'src', 'data', 'rider.json'), 'w'))
