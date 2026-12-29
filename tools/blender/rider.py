"""The rider: a race suit on a real body (Blender Studio's human base mesh, CC0), gloves with fingers, boots, guards and a full-face helmet.
python3 -I tools/assets/human.py; blender -b --disable-autoexec -P tools/blender/rider.py
Everything is modelled, painted and baked standing with the arms out, then folded into a half-sitting rest pose, so that no joint ever bends far from it."""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kitlib import *
reset(); A3 = lambda *a: np.array(a, np.float32); nrm = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9); PI = math.pi
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); SIDES = ((1, 'L'), (-1, 'R')); FLIP = A3(-1, 1, 1)

# ---------- the body
SRC = os.path.join(ROOT, '.cache', 'human', 'human-base-meshes-v1.4.1.blend')
with bpy.data.libraries.load(SRC, link=False) as (a, b): b.objects = ['GEO-body_male_realistic']
src = b.objects[0]; me = src.data; v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); F = [tuple(p.vertices) for p in me.polygons]; UV = [[tuple(me.uv_layers[0].data[i].uv) for i in p.loop_indices] for p in me.polygons]
nbr = [set() for _ in range(len(v))]
for f in F:
    for i in range(len(f)): nbr[f[i]].add(f[i - 1]); nbr[f[i - 1]].add(f[i])
E0 = np.array([(i, j) for i, n in enumerate(nbr) for j in n]); DEG = np.bincount(E0[:, 0], minlength=len(v)).astype(np.float32)
def relax(x, n, w=.5): # smooths a field on the mesh
    w = np.asarray(w, np.float32); w = w[:, None] if w.ndim == 1 and x.ndim == 2 else w
    for _ in range(n): s = np.zeros_like(x); np.add.at(s, E0[:, 0], x[E0[:, 1]]); x = x + (s / (DEG[:, None] if x.ndim == 2 else DEG) - x) * w
    return x
def ring(tip, arc): # middle of a finger, `arc` metres from its tip
    seen, cur, at, p = {tip}, {tip}, 0, v[tip]
    while True:
        nx = set().union(*[nbr[i] for i in cur]) - seen; seen |= nx; cur = nx; m = v[list(nx)].mean(0); d = np.linalg.norm(m - p)
        if at + d >= arc: return p + (m - p) * (arc - at) / d
        at += d; p = m
# joints, standing. Fingers from the mesh itself: tip vertex, then how far the joints lie from it
J = dict(hips=A3(0, -.004, .868), belly=A3(0, -.012, .975), chest=A3(0, -.004, 1.08), neck=A3(0, .004, 1.408), head=A3(0, -.018, 1.489)); S1 = dict(clav=A3(.028, -.012, 1.385), arm=A3(.19, .004, 1.338), fore=A3(.294, -.002, 1.082), hand=A3(.376, -.064, .878), thigh=A3(.094, -.006, .845), shin=A3(.143, .03, .43), foot=A3(.172, .052, .08), ball=A3(.21, -.068, .02), tip=A3(.236, -.14, .02))
TIPS = {'i': (9857, .022, .044, .066, .021), 'm': (10124, .025, .052, .076, .02), 'r': (9673, .024, .049, .07, .02), 'p': (9904, .02, .038, .056, .02)}
for f, (t, a, b, c, back) in TIPS.items(): p1, p2, w = ring(t, a), ring(t, b), ring(t, c); S1[f + '3'] = p1; S1[f + '2'] = p2; S1[f + '1'] = w + nrm(nrm(w - p2) + nrm(S1['hand'] - w)) * back; S1[f + '4'] = v[t].copy()
S1.update(t3=ring(9922, .028), t2=ring(9922, .057), t1=A3(.383, -.083, .862), t4=v[9922].copy())
# a little longer below the knee and the elbow, slightly larger hands, shoulders a little wider and higher
def pull(p, a, b, k, keep): d = b - a; L_ = np.linalg.norm(d); d = d / L_; t = np.clip((p - a) @ d, 0, L_) * keep; return p + d * (t * (k - 1))[..., None]
WIDE = A3(.014, 0, .008); FROM = {k: S1[k] + WIDE for k in ('fore', 'hand')}
def shape(p, s):
    p = p * A3(s, 1, 1); p = p + WIDE * np.where((p[..., 0] > .2) & (p[..., 2] > .5), 1, step(.06, .18, p[..., 0]) * step(.98, 1.24, p[..., 2]) * step(1.47, 1.42, p[..., 2]))[..., None]; x = p[..., 0]; z = p[..., 2]; arm = (x > .2) & (z > .5); hand = arm & (((p - FROM['hand']) @ nrm(FROM['hand'] - FROM['fore'])) > -.01); p = np.where(hand[..., None], FROM['hand'] + (p - FROM['hand']) * 1.07, p); p = pull(p, FROM['fore'], FROM['hand'], 1.09, arm * 1.); p = pull(p, S1['shin'], A3(.172, .052, .08), 1.07, ((z < .6) & (x > 0)) * 1.); return p * A3(s, 1, 1)
v = np.where(v[:, :1] >= 0, shape(v, 1), shape(v, -1)); S1 = {k: shape(p[None], 1)[0] for k, p in S1.items()}
for s, n in SIDES: J.update({k + n: p * A3(s, 1, 1) for k, p in S1.items()})
LIFT = J['hips'].copy()
def axis(p, a, b): d = b - a; L_ = np.linalg.norm(d); d = d / L_; t = (p - a) @ d; return t / L_, np.linalg.norm(p - a - d * np.clip(t, 0, L_)[..., None], axis=-1), p - a - d * t[..., None]
def normals(x):
    n = np.zeros_like(x)
    for f in FT: c = np.cross(x[f[:, 1]] - x[f[:, 0]], x[f[:, 2]] - x[f[:, 0]]); [np.add.at(n, f[:, i], c) for i in range(3)]
    return nrm(n)
FT = [np.array([(f[0], f[1], f[2]) for f in F]), np.array([(f[0], f[2], f[-1]) for f in F])]
v[:, 2] += .014 * step(1.415, 1.465, v[:, 2]) # a little more neck between collar and helmet
ax_ = np.abs(v[:, 0]); mirror1 = v * A3(1, 1, 1); mirror1[:, 0] = ax_
arm_t = axis(mirror1, S1['arm'], S1['fore'])[0]; fore_t = axis(mirror1, S1['fore'], S1['hand'])[0]; is_arm = (ax_ > .2) & (v[:, 2] > .5) & (arm_t > .15); hand = is_arm * step(.96, 1.05, fore_t); torso = (~is_arm) * step(.70, .8, v[:, 2]) * step(1.485, 1.43, v[:, 2])
# leather lies smoothly over the anatomy: flat over belly and ribs, looser over chest and shoulder blades, close to the neck
def collar(p):
    """Height above the seam of the stand-up collar, which runs round the base of the neck: low in front, high behind."""
    a = np.arctan2(np.abs(p[..., 0]), -(p[..., 1] + .012)); return p[..., 2] - (1.431 - .037 * np.clip(np.cos(a), 0, 1) ** 1.6)
high = step(1.12, 1.28, v[:, 2]); near = step(-.05, .0, collar(v)) * (~is_arm); jaw = (v[:, 2] > 1.42) & (v[:, 1] < -.088) & (~is_arm);
v = relax(v, 14, .5 * torso * (1 - high)); v = relax(v, 5, .42 * torso * high * (1 - .5 * near)); v = relax(v, 4, .4 * (1 - hand) * (1 - .5 * near)); N0 = normals(v); thick = (.0105 - .002 * high) * torso + (1 - torso) * (1 - hand) * .0085 + hand * .0016; thick = relax(thick * (1 - .6 * near), 4); v = v + N0 * thick[:, None]
keep = [i for i, f in enumerate(F) if .205 < np.mean([v[j, 2] for j in f]) < 1.489 and sum(jaw[j] for j in f) < 2]
def rim_(): # corners on the edge of the neck
    n = {}; [n.__setitem__(e, n.get(e, 0) + 1) for q in keep for f in (F[q],) for e in (tuple(sorted((f[i - 1], f[i]))) for i in range(len(f)))]; return {j for e, k in n.items() if k == 1 for j in e if v[j, 2] > 1.4}
while True: # an even edge under the helmet, without faces that would become flat
    rim = rim_(); flat = [q for q in keep if sum(j in rim for j in F[q]) > 2]
    if not flat: break
    keep = [q for q in keep if q not in flat]
v[list(rim), 2] = v[list(rim), 2].mean(); v[list(rim), 1] = np.maximum(v[list(rim), 1], -.083); print('neck edge at', round(float(v[list(rim)[0], 2]), 3), len(rim), 'corners')
used = np.unique([j for i in keep for j in F[i]]); idx = -np.ones(len(v), int); idx[used] = np.arange(len(used)); bv = v[used]; bf = [tuple(int(idx[j]) for j in F[i]) for i in keep]; buv = [UV[i] for i in keep]
def raw(name, vv, ff, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata(np.asarray(vv).tolist(), [], ff); me.update(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o = link(bpy.data.objects.new(name, me))
    if uv: l = me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', np.array([c for f in uv for c in f], np.float32).ravel())
    return o
co = lambda o: (lambda a: (o.data.vertices.foreach_get('co', a), a.reshape(-1, 3))[1])(np.empty(len(o.data.vertices) * 3, np.float32))
def put(o, a): o.data.vertices.foreach_set('co', np.asarray(a, np.float32).ravel()); o.data.update()
body = raw('body', bv, bf, buv)

# ---------- cloth: folds gather on the inside of joints; ribbed stretch panels sit on the outside
rnd = np.random.default_rng(7); KW = rnd.normal(size=(12, 3)).astype(np.float32); KP = rnd.uniform(0, 6.28, 12)
noise = lambda p, f: sum(np.sin(p @ (k * f) + q) for k, q in zip(KW, KP)) / 6
def ribs(t, w): return np.abs(((t / w) % 1) - .5) * 2
def panels(p):
    """Fields that both the shape and the paint use, for points on the body (standing). Distances in metres, below 0 inside."""
    q = p.copy(); q[..., 0] = np.abs(q[..., 0]); arm = (q[..., 0] > .2) & (q[..., 2] > .5); at, ar, ao = axis(q, S1['arm'], S1['fore']); ft, fr, fo = axis(q, S1['fore'], S1['hand']); tt, tr, to = axis(q, S1['thigh'], S1['shin']); st, sr, so = axis(q, S1['shin'], S1['foot'])
    La, Lf, Lt, Ls = (np.linalg.norm(S1[b] - S1[a]) for a, b in (('arm', 'fore'), ('fore', 'hand'), ('thigh', 'shin'), ('shin', 'foot'))); arm = arm & (at > .1); return dict(q=q, x=q[..., 0], y=q[..., 1], z=q[..., 2], arm=arm, at=at, ao=ao, ft=ft, fo=fo, tt=tt, to=to, st=st, so=so, La=La, Lf=Lf, Lt=Lt, Ls=Ls)
def sculpt(p):
    g = panels(p); n = noise(p, 13); n2 = noise(p + .3, 60); n3 = noise(p * A3(1, 1, .6) + .7, 19); soft = g['arm'] * step(.2, .23, g['x']); arm = soft * step(.1, .32, g['at']); leg = (~g['arm']) * step(.9, .8, g['z']); out = np.zeros(p.shape[:-1], np.float32); inn = lambda o, d: step(-.25, .75, nrm(o) @ nrm(A3(*d))); patch = lambda q=0.: step(-.35, .45, n3 + q)
    fold = lambda t, f, k=2.6: (lambda w: np.sign(w) * np.abs(w) ** .8)(np.sin(t * f + n * k + n3 * 1.3))
    elb = np.exp(-((g['at'] - 1) * g['La'] / .055) ** 2); out += arm * elb * inn(g['ao'], (-.2, -1, .1)) * .0042 * fold(g['at'] * g['La'], 330, 1.6)
    out += soft * step(.1, .25, g['at']) * step(.6, .25, g['at']) * inn(g['ao'], (-1, -.4, 0)) * .0024 * fold(g['at'] * g['La'], 200) * patch()
    out += arm * step(.08, .3, g['ft']) * step(1.0, .7, g['ft']) * .0011 * fold(g['ft'] * g['Lf'], 170) * patch(.1)
    kn = np.exp(-((g['tt'] - 1) * g['Lt'] / .065) ** 2); out += leg * kn * inn(g['to'], (0, 1, 0)) * .0042 * fold(g['tt'] * g['Lt'], 290, 1.7)
    out += leg * step(.3, .04, g['tt']) * step(-.02, .04, g['tt']) * inn(g['to'], (0, -1, 0)) * .0034 * fold(g['tt'] * g['Lt'] + g['x'] * .5, 190, 2.2)
    out += leg * step(.06, .3, g['st']) * .0017 * fold(g['st'] * g['Ls'], 120, 3.4) * patch() + leg * step(.2, .5, g['tt']) * step(.85, .6, g['tt']) * .0014 * fold(g['tt'] * g['Lt'], 95, 3.6) * patch()
    tor = (1 - g['arm']) * step(.86, .92, g['z']) * step(1.4, 1.3, g['z']); out += tor * np.exp(-((g['z'] - 1.0) / .055) ** 2) * inn(p * A3(1, 1, 0), (0, -1, 0)) * .003 * fold(g['z'], 210, 2.4) * patch(.2)
    out += tor * step(1.1, 1.2, g['z']) * step(.08, .13, g['x']) * step(.2, .165, g['x']) * .0013 * fold(g['x'] + g['z'] * .5, 170) * patch(-.1)
    c = np.where(g['arm'] | (g['z'] < 1.36), -1, collar(p)); out += tor * step(1.25, 1.4, g['z']) * step(-.02, -.05, c) * step(.03, .06, g['x']) * step(.2, .165, g['x']) * .0010 * fold(g['x'] * .8 - g['z'], 150, 1.8) * patch(-.15) # small folds between neck and shoulder
    out = out * step(.0, -.004, c) + .0042 * step(-.0005, .0025, c) * step(.0345, .032, c) + .0016 * np.exp(-((c - .0035) / .0016) ** 2) - .0013 * np.exp(-((c + .0012) / .0011) ** 2) # the collar: piping, band, upper edge
    out += (g['y'] < 0) * (.0019 * step(.0008, -.0008, np.maximum(np.abs(p[..., 0] - .006) - .019, np.abs(c - .0175) - .0065)) - .0022 * np.exp(-((p[..., 0] + .013) / .0012) ** 2) * step(-.06, -.01, c) * step(.032, .028, c)) * (c > -.5) # its tab and the end of the zip
    out += (n2 * .0005 + n * .0008) * (1 - step(.97, 1.03, g['ft']) * g['arm'])
    out += step(.003, -.004, stretch(g)) * (ribs(np.where(g['arm'], g['at'] * g['La'], np.where(g['z'] > .86, g['z'], g['tt'] * g['Lt'])), .0085) - .35) * .0032 - out * step(.003, -.004, stretch(g)) * .7
    return out - .0045 * g['arm'] * step(.6, .7, g['ft']) * step(1.06, .98, g['ft']) # the sleeve goes inside the cuff
def stretch(g):
    """Ribbed panels: outside of the elbow, above and below the knee, small of the back."""
    o = nrm(g['ao']); e = np.maximum(np.abs((g['at'] - .93) * g['La']) - .048, (.25 - o @ nrm(A3(.35, 1, .1))) * .05); k = nrm(g['to']); kn = np.maximum(np.abs((g['tt'] - .9) * g['Lt']) - .04, (.1 - k @ A3(0, -1, 0)) * .06); b = np.maximum(np.abs(g['z'] - .99) - .055, np.maximum(g['x'] - .085, -g['y'])); return np.where(g['arm'], e, np.where(g['z'] > .86, b, kn))
def subdiv(o, n): m = o.modifiers.new('s', 'SUBSURF'); m.levels = n; m.render_levels = n; m.uv_smooth = 'NONE'; me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); h = link(bpy.data.objects.new(o.name + '_hi', me)); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); return h
def vnorm(o): a = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertex_normals.foreach_get('vector', a); return a.reshape(-1, 3)
hi = subdiv(body, 4); h = co(hi); n = vnorm(hi); h = h + n * sculpt(h)[:, None]; put(hi, h); put(body, h[:len(bv)]) # the first corners of the fine mesh are those of the coarse one
print('body', len(body.data.polygons), 'fine', len(hi.data.polygons))

# ---------- separate pieces. PART: what the paint has to know; BONE: rigid pieces hang on one bone
PARTS = [dict(name='body', lo=body, hi=hi, bone=None)]
def part(name, F_, tris, bone, kind=0.): f = F_.mesh(name + '_hi', []); l = decimate(copy(f, name), tris); PARTS.append(dict(name=name, lo=l, hi=f, bone=bone, kind=kind)); return l
def frame3(d, up): y = nrm(d); x = nrm(np.cross(y, up)); return np.stack([x, y, np.cross(x, y)], 1).astype(np.float32)
fwd = lambda f, R, c: (lambda p: f((p - c) @ R))
def shell(P, prims, name, tris, bone, vox=.002, kind=0., pad=.012):
    lo = np.min([q[1] for q, *_ in prims], 0) - pad; hi_ = np.max([q[2] for q, *_ in prims], 0) + pad; G = Field(lo, hi_, vox); [G.add(*q, k=k, sub=s) for q, k, s in prims]; return part(name, G, tris, bone, kind)
# guards on knees and elbows, sitting on the cloth
for s, n in SIDES:
    m = A3(s, 1, 1); k = S1['shin']; d = nrm(S1['foot'] - S1['thigh']); f = nrm(np.cross(np.cross(d, A3(0, -1, 0)), d)); R = np.stack([nrm(np.cross(f, d)), f, d], 1) * m[:, None]; c = (k + f * .049) * m
    shell(0, [(ell(c, (.06, .034, .088), R), .004, False), (rbox(c + (f * .018) * m, (.026, .011, .036), .009, R), .006, False), (rbox(c + (f * .02 - d * .053) * m, (.03, .012, .004), .003, R), .003, True), (rbox(c + (f * .02 + d * .053) * m, (.03, .012, .004), .003, R), .003, True), (ell(c - (f * .02) * m, (.078, .034, .11), R), .004, True)], 'knee' + n, 900, 'knee' + n, .0016, 1.)
    e = S1['fore']; d = nrm(S1['hand'] - S1['arm']); f = nrm(A3(.45, 1, .15) - d * (A3(.45, 1, .15) @ d)); R = np.stack([nrm(np.cross(f, d)), f, d], 1) * m[:, None]; c = (e + f * .04) * m
    shell(0, [(ell(c, (.036, .02, .052), R), .004, False), (rbox(c + (f * .014) * m, (.017, .008, .024), .006, R), .005, False), (ell(c - (f * .018) * m, (.05, .021, .07), R), .004, True)], 'elbow' + n, 560, 'elbow' + n, .0014, 1.)
# gloves: cuff over the sleeve, knuckle guard, slide puck in the palm
HD = nrm(S1['m1'] - S1['hand']); KN = nrm(S1['p1'] - S1['i1']); BACKH = nrm(np.cross(HD, KN)); BACKH = BACKH * np.sign(BACKH[0]); SIDEH = nrm(np.cross(BACKH, HD)) # BACKH: out of the back of the hand
for s, n in SIDES:
    m = A3(s, 1, 1); a, w = S1['fore'], S1['hand']; d = nrm(w - a); L_ = np.linalg.norm(w - a); x = nrm(np.cross(d, BACKH)); y = np.cross(x, d); R = np.stack([x, y, d], 1) * m[:, None]; at = lambda t, o=0: (a + d * L_ * t + BACKH * o) * m
    cone = lambda t0, t1, r0, r1, sq: (lambda C: (lambda p: (lambda q: (np.sqrt((q[..., 0] / sq) ** 2 + q[..., 1] ** 2) - (r0 + (r1 - r0) * np.clip(q[..., 2] / (L_ * (t1 - t0)), 0, 1))) * .95)((p - C) @ R), np.minimum(at(t0), at(t1)) - .07, np.maximum(at(t0), at(t1)) + .07))(at(t0))
    G = Field(np.minimum(at(.55), at(1.05)) - .062, np.maximum(at(.55), at(1.05)) + .062, .0016); G.add(*cone(.6, 1.03, .0445, .0335, 1.14), k=.002); G.add(*cone(.55, 1.08, .0415, .0295, 1.14), k=.003, sub=True)
    bx = G.box(G.lo, G.lo + (G.n - 1) * G.vox); t_ = ((bx[1] - at(0)) @ (d * m)) / L_; G.d = np.maximum(G.d, np.maximum((.61 - t_) * L_, (t_ - 1.03) * L_)); G.add(*rbox(at(.9, .032), (.024, .006, .013), .004, R), k=.004); part('cuff' + n, G, 700, 'twist' + n)
    kc = (S1['i1'] + S1['p1']) / 2 + BACKH * .0135 + HD * .001; RH = np.stack([SIDEH, BACKH, HD], 1) * m[:, None]; shell(0, [(rbox((S1[f + '1'] + BACKH * (.0125 if f in 'ir' else .014 if f == 'm' else .011)) * m, (.0095, .0055, .013), .005, RH), .008, False) for f in 'imrp'], 'guard' + n, 420, 'hand' + n, .0011, 1.)
    pc = S1['hand'] + HD * .05 - BACKH * .0265; shell(0, [(ell(pc * m, (.027, .0085, .025), RH), .003, False), (rbox((pc + BACKH * .008) * m, (.02, .008, .018), .004, RH), .004, False)], 'puck' + n, 300, 'hand' + n, .0011, 1.)
# boots, built pointing straight ahead and then turned out
YAW = math.atan2(S1['ball'][0] - S1['foot'][0], -(S1['ball'][1] - S1['foot'][1])) * .8; AN = S1['foot']; SHIN = nrm(S1['shin'] - AN)
for s, n in SIDES:
    cy, sy = math.cos(YAW), math.sin(YAW); RB = A3([cy, sy, 0], [-sy, cy, 0], [0, 0, 1]).T; RB = RB * A3(s, 1, 1)[:, None]; O = A3(AN[0], AN[1], 0) * A3(s, 1, 1); W_ = lambda p: O + (RB @ A3(*p)); g0 = O - .34; G = Field(O - A3(.15, .27, .03), O + A3(.15, .14, .335), .0019); b_ = lambda c, r: ell(W_(c), r, RB)
    for c, r, k in (((0, .03, .052), (.0375, .043, .05), .01), ((0, -.03, .054), (.037, .075, .045), .03), ((.004, -.105, .04), (.047, .062, .034), .035), ((.003, -.152, .034), (.041, .046, .027), .03)): G.add(*b_(c, r), k=k)
    top = A3(.165, .063, .285); mm = A3(s, 1, 1); G.add(*caps(W_((0, -.012, .075)), A3(.171, .055, .125) * mm, .043, .047), k=.03); G.add(*caps(A3(.171, .056, .12) * mm, top * mm, .0485, .0575), k=.022)
    P_ = G.box(G.lo, G.lo + (G.n - 1) * G.vox)[1]; q = (P_ - O) @ RB; up = (P_ - AN * mm) @ (SHIN * mm); G.d = np.maximum(G.d, up - .165) # flat top
    ankle = np.abs(up - .042) - .003; G.d = np.where((np.abs(up - .042) < .012) & (q[..., 1] > -.055), G.d + .0028 * np.exp(-(ankle / .004) ** 2 * (ankle > 0)), G.d) # hinge line between shaft and foot
    G.d = G.d - .0035 * step(.02, .026, up - .042) * step(.166, .15, up) * step(-.012, -.03, q[..., 1] - (up - .05) * -.12) * step(.036, .03, np.abs(q[..., 0])) # shin plate
    for zs, ys in ((.092, -.052), (.071, -.085)): st = np.maximum(np.abs((q[..., 1] - ys) * .75 + (q[..., 2] - zs) * .66) - .0095, .045 - q[..., 2]); G.d = G.d - .0034 * step(.0015, -.0015, st) # straps
    G.d = np.maximum(G.d, .021 - q[..., 2]); foot2 = G.d.copy(); iz = lambda z: int(np.clip(round((z - G.lo[2]) / G.vox), 0, G.n[2] - 1)); plan = foot2[:, :, iz(.024):iz(.05)].min(2)[:, :, None]; spring = .010 * step(-.1, -.2, q[..., 1]) + .003 * step(.03, .075, q[..., 1]); zz = q[..., 2] - spring
    sole = np.maximum(plan - .0045, np.maximum(-.004 - zz, zz - .024)); sole = np.maximum(sole, -.0 - .0035 + .0025 * step(.6, .8, ribs(q[..., 1] + .3 * np.abs(q[..., 0]), .017)) - zz); G.d = np.minimum(G.d, sole + .0); mid_ = np.abs(zz - .0085) < .0012; G.d = np.where(mid_ & (plan > -.008), G.d + .0016, G.d); part('boot' + n, G, 2300, 'boot')
# helmet
H = A3(0, -.038, 1.577); G = Field(H - A3(.155, .2, .19), H + A3(.155, .235, .17), .0019); P_ = G.box(G.lo, G.lo + (G.n - 1) * G.vox)[1]; q = P_ - H; ga = lambda pr, k=.02, **o: G.add(*pr, k=k, **o); ax = np.abs(q[..., 0])
ga(ell(H + A3(0, .012, .012), (.121, .15, .133))); ga(ell(H + A3(0, .03, -.05), (.112, .122, .095)), .05); ga(caps(H + A3(-.05, -.088, -.082), H + A3(.05, -.088, -.082), .042), .05); ga(caps(H + A3(0, -.106, -.084), H + A3(0, -.09, -.08), .039), .04); ga(ell(H + A3(0, -.05, -.012), (.102, .112, .088)), .045) # shell, neck roll, chin bar
ga(caps(H + A3(-.035, .13, .07), H + A3(.035, .13, .07), .02, .02), .05); ga(rbox(H + A3(0, .158, .066), (.052, .03, .006), .005, np.array([[1, 0, 0], [0, .94, -.34], [0, .34, .94]])), .012) # small wing
G.d = np.maximum(G.d, -(q[..., 2] + .137 - .02 * step(-.02, -.14, q[..., 1]) - .008 * step(.0, .12, q[..., 1]))); ga(ell(H + A3(0, 0, -.17), (.083, .1, .115)), .012, sub=True); smooth_ = G.d.copy()
an = np.arctan2(q[..., 0], -(q[..., 1] - .03)); ztop = .047 - .006 * np.abs(an) ** 2; zbot = -.036 + .012 * np.abs(an) ** 1.5; EYE = np.maximum(np.maximum(q[..., 2] - ztop, zbot - q[..., 2]), (np.abs(an) - 1.33) * .12); EYE = np.where(q[..., 1] < .06, EYE, 1)
G.d = np.where(EYE < .006, smooth_ + .0045 * step(.006, .001, EYE) - .0022 * step(-.002, -.005, EYE), G.d) # groove round the visor, visor a little proud of it
def slot(x, z, w, h_, front=True, r=.004): d_ = np.stack([np.abs(ax - x) - w, np.abs(q[..., 2] - z) - h_], -1); e = np.linalg.norm(np.maximum(d_, 0), axis=-1) + np.minimum(d_.max(-1), 0) - r; return np.where(q[..., 1] < 0 if front else q[..., 1] > 0, e, 1)
VENT = np.minimum.reduce([slot(.04, -.092, .02, .0045), slot(0, -.105, .012, .004), slot(.052, .092, .004, .02), slot(.04, -.03, .004, .022, False)]); G.d = G.d + .0075 * step(.001, -.001, VENT); RIDGE = np.abs(ax - .046 - .012 * q[..., 1] / .1) ; G.d = G.d - .003 * step(.0065, .003, RIDGE) * step(.05, .08, q[..., 2])
PIV = np.sqrt((q[..., 1] - .0) ** 2 + (q[..., 2] - .004) ** 2); G.d = G.d - .0045 * step(.021, .0185, PIV) * (ax > .08) + .002 * step(.0025, .001, np.abs(PIV - .013)) * (ax > .08); part('helmet', G, 5200, 'head', 1.)
print('parts', [(p['name'], len(p['lo'].data.polygons)) for p in PARTS])
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rider_finish.py')).read())
