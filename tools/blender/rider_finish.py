"""Second half of rider.py: skeleton, weights, paint, baking, rest pose, export."""
if os.environ.get('LOOK'):
    clay = {'body': '#b9543a', 'knee': '#dddddd', 'elbow': '#dddddd', 'cuff': '#333333', 'guard': '#dddddd', 'puck': '#d8b020', 'boot': '#444444', 'helmet': '#dddddd'}
    for p in PARTS: o = p['hi']; k = p['name'].rstrip('LR'); o.data.materials.clear(); o.data.materials.append(mat('c' + k, clay[k], .5)); o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons)); p['lo'].hide_render = True
    for f, t, d, a, r in (('all', (0, 0, .88), 3.9, ((25, 8), (155, 12)), (900, 1200)), ('hand', (.40, -.1, .82), .75, ((20, 5), (100, 0), (-80, 0)), (700, 700)), ('boot', (.19, -.02, .15), 1.1, ((35, 15), (120, 10), (200, 20)), (700, 600)), ('head', (0, -.03, 1.55), 1.25, ((30, 8), (90, 4), (160, 12)), (700, 700)), ('knee', (.12, 0, .45), 1.4, ((25, 5), (160, 5)), (700, 700))): preview(f"{os.environ['LOOK']}/{f}", t, d, a, r)
    sys.exit()
# ---------- weights: bone heat for the body, then helper bones that turn half way at every joint
FING = [f + str(i) for f in 'imrpt' for i in (1, 2, 3)]
BONES = [('hips', None, 'hips', 'belly'), ('belly', 'hips', 'belly', 'chest'), ('chest', 'belly', 'chest', 'neck'), ('neck', 'chest', 'neck', 'head'), ('head', 'neck', 'head', None)]
for n in 'LR':
    for a, b, c, d in (('clav', 'chest', 'clav', 'arm'), ('arm', 'clav', 'arm', 'fore'), ('delt', 'clav', 'arm', None), ('elbow', 'arm', 'fore', None), ('fore', 'arm', 'fore', 'hand'), ('twist', 'fore', 'hand', None), ('hand', 'fore', 'hand', 'm1'), ('seat', 'hips', 'thigh', None), ('thigh', 'hips', 'thigh', 'shin'), ('knee', 'thigh', 'shin', None), ('shin', 'thigh', 'shin', 'foot'), ('ankle', 'shin', 'foot', None), ('foot', 'shin', 'foot', 'ball'), ('toes', 'foot', 'ball', 'tip')): BONES.append((a + n, b if b in ('chest', 'hips') else b + n, c + n, d and d + n))
    for f in FING: BONES.append((f + n, ('hand' if f[1] == '1' else f[0] + str(int(f[1]) - 1)) + n, f + n, f[0] + str(int(f[1]) + 1) + n))
NB = [b[0] for b in BONES]; IB = {n: i for i, n in enumerate(NB)}; HELP = ('delt', 'elbow', 'twist', 'seat', 'knee', 'ankle', 'toes')
heat = [b for b in BONES if b[3] and b[0].rstrip('LR') not in HELP and b[0].rstrip('LR') != 'foot']
arm_ = bpy.data.armatures.new('heat'); rig = link(bpy.data.objects.new('heat', arm_)); bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
for n, p, a, b in heat: e = arm_.edit_bones.new(n); e.head = J[a].tolist(); e.tail = J[b].tolist()
bpy.ops.object.mode_set(mode='OBJECT'); hb = copy(body, 'hb'); bpy.ops.object.select_all(action='DESELECT'); hb.select_set(True); rig.select_set(True); bpy.context.view_layer.objects.active = rig; bpy.ops.object.parent_set(type='ARMATURE_AUTO')
W = np.zeros((len(BONES), len(bv)), np.float32); gi = {g.index: IB[g.name] for g in hb.vertex_groups if g.name in IB}
for vt in hb.data.vertices:
    for g in vt.groups:
        if g.group in gi: W[gi[g.group], vt.index] = g.weight
bpy.data.objects.remove(hb); bpy.data.objects.remove(rig); print('unweighted', int((W.sum(0) < .01).sum()))
if (W.sum(0) < .01).mean() > .02: sys.exit('STOP: bone heat found no weights; look for flat faces or loose corners in the body')
nb2 = [set() for _ in range(len(bv))]
for f in bf:
    for i in range(len(f)): nb2[f[i]].add(f[i - 1]); nb2[f[i - 1]].add(f[i])
E2 = np.array([(i, j) for i, n in enumerate(nb2) for j in n]); D2 = np.bincount(E2[:, 0], minlength=len(bv)).astype(np.float32)
P = co(body); g = panels(P); tip = step(.9, 1.1, g['ft']) * g['arm']
for _ in range(7): s = np.zeros_like(W.T); np.add.at(s, E2[:, 0], W.T[E2[:, 1]]); W = W + ((s / D2[:, None]).T - W) * (.5 - .42 * tip)
ball_ = np.exp(-(np.linalg.norm(P * np.where(P[:, :1] < 0, A3(-1, 1, 1), A3(1, 1, 1)) - S1['arm'], axis=1) / .085) ** 4) # wide, soft transitions round the shoulder joint
for _ in range(10): s = np.zeros_like(W.T); np.add.at(s, E2[:, 0], W.T[E2[:, 1]]); W = W + ((s / D2[:, None]).T - W) * .5 * ball_
W[:, W.sum(0) < .01] = 0; W /= np.maximum(W.sum(0), 1e-6); w_ = lambda n: W[IB[n]]
def half(a, b, h, k=1.): m = np.minimum(w_(a), w_(b)) * k; W[IB[h]] += 2 * m; W[IB[a]] -= m; W[IB[b]] -= m
for s, n in SIDES: half('clav' + n, 'arm' + n, 'delt' + n); half('chest', 'arm' + n, 'delt' + n); half('arm' + n, 'fore' + n, 'elbow' + n); half('hips', 'thigh' + n, 'seat' + n); half('thigh' + n, 'shin' + n, 'knee' + n); t = step(.25, .95, g['ft']) * w_('fore' + n); W[IB['twist' + n]] += t; W[IB['fore' + n]] -= t
def rigid(o, name, p):
    w = np.zeros((len(BONES), len(p)), np.float32); s = 1 if name[-1] == 'L' else -1
    if not name.startswith('boot'): w[IB[name]] = 1; return w
    n = name[-1]; m = A3(s, 1, 1); q = (p * m - A3(AN[0], AN[1], 0)); y = q[:, 1] * math.cos(YAW) - q[:, 0] * math.sin(YAW); u = (p * m - AN) @ SHIN; a = step(.004, .034, u); b = step(.044, .072, u); t = step(-.088, -.125, y); w[IB['shin' + n]] = b; w[IB['ankle' + n]] = a * (1 - b); w[IB['foot' + n]] = (1 - a) * (1 - t); w[IB['toes' + n]] = (1 - a) * t; return w
# ---------- one mesh, baked with the pieces laid out apart
POS, PID, KIND, WS = [], [], [], [W]
for i, p in enumerate(PARTS):
    lo, hi_ = p['lo'], p['hi']; c = co(lo); k = {'body': .18, 'boot': .4, 'cuff': .22, 'puck': .5}.get(p['name'].rstrip('LR'), 1.); POS.append(c.copy()); PID += [i] * len(c); KIND += [k] * len(c)
    if i: WS.append(rigid(lo, p['bone'] + p['name'][-1] if p['bone'] == 'boot' else p['bone'], c)); bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.004); bpy.ops.object.mode_set(mode='OBJECT')
    if lo.data.uv_layers: lo.data.uv_layers[0].name = 'UVMap'
    lo.data.materials.clear(); hi_.data.materials.clear(); lo.data.polygons.foreach_set('material_index', [0] * len(lo.data.polygons)); put(lo, c + A3(i * 1.2, 0, 0)); put(hi_, co(hi_) + A3(i * 1.2, 0, 0))
def union(objs, name): bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name; return o
nh = [p['name'] for p in PARTS]; lo = union([p['lo'] for p in PARTS], 'rider'); hi = union([p['hi'] for p in PARTS], 'fine'); POS = np.concatenate(POS); PID = np.array(PID, np.float32); KIND = np.array(KIND, np.float32); W = np.concatenate(WS, 1)
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.004, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
lo.data.materials.append(mat('rider')); hi.data.materials.append(mat('fine')); SIZE = 2048; bake(hi, lo, SIZE, 'rider', cage=.0045, uv=False)
def attr_bake(values, size): # any numbers per corner of the mesh as a picture
    a = lo.data.attributes.new('tmp', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', values.astype(np.float32).ravel()); img = bpy.data.images.new('t', size, size, float_buffer=True); img.colorspace_settings.name = 'Non-Color'; m = bpy.data.materials.new('t'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); q = t.nodes.new('ShaderNodeAttribute'); q.attribute_name = 'tmp'; e = t.nodes.new('ShaderNodeEmission'); u = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(q.outputs['Vector'], e.inputs[0]); t.links.new(e.outputs[0], u.inputs[0]); n = t.nodes.new('ShaderNodeTexImage'); n.image = img; t.nodes.active = n
    keep = lo.data.materials[0]; lo.data.materials[0] = m; s = bpy.context.scene; s.cycles.samples = 1; s.render.bake.use_selected_to_active = False; s.render.bake.margin = 0; bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo; bpy.ops.object.bake(type='EMIT'); r = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(r); lo.data.materials[0] = keep; lo.data.attributes.remove(lo.data.attributes['tmp']); bpy.data.images.remove(img); return r.reshape(size, size, 4)
BIG = SIZE * 2; pm = attr_bake(POS, BIG); cover = pm[..., 3] > .5; pid = np.full((BIG, BIG), -1); pid[cover] = np.round(attr_bake(np.stack([PID, PID * 0, PID * 0], 1), BIG)[cover][:, 0]).astype(int); nm = attr_bake(vnorm(lo), BIG)
# for suits.py: where on the standing body every point of the picture lies, which way it faces and which piece it belongs to; the bones it hangs on
def half_(a): return a.reshape(SIZE, 2, SIZE, 2, -1)
hc = half_(cover); hn = np.maximum(hc.sum((1, 3)), 1); np.savez_compressed(f'{RAW}/rider_map.npz', pos=(half_(pm[..., :3] * cover[..., None]).sum((1, 3)) / hn).astype(np.float32), nor=(half_(nm[..., :3] * cover[..., None]).sum((1, 3)) / hn).astype(np.float16), part=half_(pid).max((1, 3))[..., 0].astype(np.int8), names=np.array(nh), J=np.array([J[k] for k in J]), Jn=np.array(list(J)), H=H, AN=AN, SHIN=SHIN, HD=HD, BACKH=BACKH, YAW=YAW)
# ---------- paint. 0 black, 1 first colour, 2 second colour, 3 dark leather
BLK, CA, CB, DK = range(4)
def paint(p, nn, part):
    m = A3(1 if part[-1] != 'R' else -1, 1, 1); c = np.full(len(p), BLK); k = part.rstrip('LR')
    if k == 'body':
        g = panels(p); x, y, z, arm = g['x'], g['y'], g['z'], g['arm']; c[:] = CA; o = nrm(g['ao']); tor = ~arm & (z > .84); edge = .95 + .3 * x - .05 * step(-.02, .06, y) * step(.08, .0, x)
        def put_(sel, col): c[sel] = col
        put_(tor & (x > .112 - .1 * (z - 1.05)) & (z < 1.235) & (np.abs(y - .0) < .062), DK); d = z - (1.2 + x * .72); yoke = (z > .84) & ~(arm & (g['at'] > .4)); put_(yoke & (np.abs(d) < .021), CB); put_(yoke & (np.abs(d + .031) < .0045), CB); cl = np.where(z > 1.36, collar(p), -1); put_(tor & (cl > 0), DK); put_(tor & (np.abs(cl - .0032) < .0028), CB); put_(tor & (cl > .033), BLK)
        put_(~arm & (z < edge), DK); put_(~arm & (np.abs(z - edge) < .006), BLK)
        # arms: a stripe from the shoulder to the cuff, dark underside
        aa = arm & (g['at'] < 1) ; u = o @ nrm(A3(-1, .0, -.42)); put_(aa & (u > .55), DK); fo = nrm(g['fo']); put_(arm & (g['at'] >= .97) & (fo @ nrm(A3(-.9, -.2, -.3)) > .1), DK); s_ = np.abs(y - .004 - g['ft'].clip(0, 1) * -.05); put_(arm & (d < -.04) & (s_ < .012) & (x > .15) & (np.where(g['at'] < 1, o[:, 0], fo[:, 0]) > 0), CB); put_(arm & (np.abs((g['at'] - .52) * g['La']) < .004), BLK)
        h_ = g['ft'] > .93; put_(arm & h_, BLK); hv = (g['q'] - S1['hand']); hd = hv @ HD; ho = (hv @ BACKH); hs = hv @ SIDEH; put_(arm & h_ & (ho > .004) & (np.abs(hs) < .023) & (hd > .018) & (hd < .062), CA)
        # legs: a tapering panel outside with a thin line round it, suede inside and on the seat
        t = nrm(g['to']); leg = ~arm & (z < edge - .006) & (z > .4); ang = np.arccos(np.clip(t @ nrm(A3(1, .12, 0)), -1, 1)); w = .78 - .42 * np.clip(g['tt'], 0, 1); hz = g['tt']; put_(leg & (ang < w) & (hz < .8), CA); put_(leg & (np.abs(ang - w) < .075) & (hz < .8), CB); put_(leg & (np.abs((hz - .8) * g['Lt']) < .005) & (ang < w), CB); put_(leg & (hz < .9) & (t[:, 0] < -.35), BLK); put_(~arm & (z < .945) & (z > .72) & (y > .045) & (x < .087), BLK); so = nrm(g['so']); sh = ~arm & (z <= .4); put_(sh & (np.abs(np.arccos(np.clip(so @ nrm(A3(1, .1, 0)), -1, 1))) < .3), CA)
        put_(stretch(g) < 0, BLK); return c
    if k in ('knee', 'elbow'):
        f = nrm(A3(0, -1, .12)) if k == 'knee' else nrm(A3(.45, 1, .15)); j = S1['shin'] if k == 'knee' else S1['fore']; h = ((p * m - j) @ f); a = .0775 if k == 'knee' else .0515; r = np.linalg.norm((p * m - j) - h[:, None] * f, axis=1); c[:] = BLK; c[r < (.066 if k == 'knee' else .04)] = CB; c[h > a] = CA; return c
    if k == 'cuff': t = axis(p * m, S1['fore'], S1['hand'])[0]; c[(t < .665)] = CB; o = (p * m - S1['fore'] - nrm(S1['hand'] - S1['fore']) * (t * np.linalg.norm(S1['hand'] - S1['fore']))[:, None]) @ BACKH; c[(o > .0355) & (t > .82)] = CA; return c
    if k == 'guard': c[:] = CB; return c
    if k == 'puck': c[:] = CA; return c
    if k == 'boot':
        q = p * m - A3(AN[0], AN[1], 0); q = np.stack([q[:, 0] * math.cos(YAW) + q[:, 1] * math.sin(YAW), -q[:, 0] * math.sin(YAW) + q[:, 1] * math.cos(YAW), q[:, 2]], 1); z = q[:, 2] - .010 * step(-.1, -.2, q[:, 1]) - .003 * step(.03, .075, q[:, 1]); u = (p * m - AN) @ SHIN
        for zs, ys in ((.092, -.052), (.071, -.085)): c[(np.maximum(np.abs((q[:, 1] - ys) * .75 + (q[:, 2] - zs) * .66) - .0095, .045 - q[:, 2]) < 0)] = CA
        c[(u > .066) & (u < .19) & (q[:, 1] - (u - .05) * -.12 < -.024) & (np.abs(q[:, 0]) < .033)] = CB; c[(q[:, 1] > .045) & (u < .03) & (z > .03)] = DK; c[(q[:, 1] < -.135) & (z > .027)] = DK; c[(z > .0095) & (z < .0235)] = CB; c[z <= .0095] = BLK; c[u > .19] = BLK; return c
    if k == 'helmet':
        q = p - H; ax = np.abs(q[:, 0]); an = np.arctan2(q[:, 0], -(q[:, 1] - .03)); ztop = .047 - .006 * np.abs(an) ** 2; zbot = -.036 + .012 * np.abs(an) ** 1.5; E = np.maximum(np.maximum(q[:, 2] - ztop, zbot - q[:, 2]), (np.abs(an) - 1.33) * .12); E[q[:, 1] >= .06] = 1; c[:] = CA
        c[(np.abs(ax - .036 - .1 * np.clip(q[:, 1], -.1, .12) * .2) < .0115) & (q[:, 2] > .052)] = CB; w = q[:, 2] + .055 + .42 * q[:, 1]; c[(np.abs(w) < .014) & (q[:, 1] > -.115)] = CB; c[(np.abs(w + .022) < .003) & (q[:, 1] > -.115)] = CB; c[(q[:, 1] > .139) & (np.abs(q[:, 2] - .066) < .03) & (ax < .054)] = CB; c[(np.linalg.norm(q[:, 1:] - A3(0, .004), axis=1) < .0195) & (ax > .08)] = DK
        sl = lambda x, z, w, h, fr=True: np.where((q[:, 1] < 0) == fr, np.maximum(np.abs(ax - x) - w, np.abs(q[:, 2] - z) - h) - .0035, 1); c[np.minimum.reduce([sl(.04, -.092, .02, .0045), sl(0, -.105, .012, .004), sl(.052, .092, .004, .02), sl(.04, -.03, .004, .022, False)]) < 0] = BLK; c[E < .0045] = BLK; c[(q[:, 2] < -.118) | ((q[:, 2] < -.05) & (np.sum(nn * nrm(q * A3(1, 1, .0)), 1) < 0))] = BLK; return c
col = np.zeros((BIG, BIG), np.uint8)
for i, n in enumerate(nh): sel = pid == i; col[sel] = paint(pm[sel][:, :3], nm[sel][:, :3], n)
def spread(a, ok, n): # colours run a little over the edges of the pieces
    for _ in range(n):
        for ax in (0, 1):
            for d in (1, -1): b = np.roll(a, d, ax); o = np.roll(ok, d, ax) & ~ok; a = np.where(o if a.ndim == 2 else o[..., None], b, a); ok = ok | o
    return a
col = spread(col, cover, 16); masks = np.stack([(col == k).astype(np.float32) for k in (CA, CB, DK)], -1); masks = masks.reshape(SIZE, 2, SIZE, 2, 3).mean((1, 3))
def save(a, f): i = bpy.data.images.new('s', SIZE, SIZE); i.colorspace_settings.name = 'Non-Color'; b = np.ones((SIZE, SIZE, 4), np.float32); b[..., :3] = a; i.pixels.foreach_set(b.ravel()); i.file_format = 'PNG'; i.filepath_raw = f; i.save()
save(masks, f'{RAW}/rider_m.png')
# ---------- half-sitting rest pose
def rot(a, t): a = nrm(np.array(a, np.float64)); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3) + math.sin(t) * K + (1 - math.cos(t)) * K @ K
def root(M): q = Matrix(M.tolist()).to_quaternion(); q = Quaternion().slerp(q, .5); return np.array(q.to_matrix())
RAD = math.radians; Rw, Jn = {}, {}; X_ = (1, 0, 0); Rw['hips'] = rot(X_, RAD(-6)); Rw['belly'] = rot(X_, RAD(0)); Rw['chest'] = rot(X_, RAD(6)); Rw['neck'] = rot(X_, RAD(3)); Rw['head'] = np.eye(3)
for s, n in SIDES:
    q = lambda k: J[k + n]; Rw['clav' + n] = Rw['chest'] @ rot((0, 0, 1), s * RAD(-6)); Rw['arm' + n] = rot((0, 1, 0), s * RAD(4)) @ rot(X_, RAD(-46)); h = np.cross(q('fore') - q('arm'), q('hand') - q('fore')); Rw['fore' + n] = Rw['arm' + n] @ rot(h, RAD(52)); Rw['hand' + n] = Rw['fore' + n]; Rw['twist' + n] = Rw['fore' + n]; Rw['delt' + n] = Rw['clav' + n] @ root(Rw['clav' + n].T @ Rw['arm' + n]); Rw['elbow' + n] = Rw['arm' + n] @ root(Rw['arm' + n].T @ Rw['fore' + n])
    Rw['thigh' + n] = rot(X_, RAD(-58)); Rw['shin' + n] = rot(X_, RAD(4)); Rw['foot' + n] = Rw['toes' + n] = Rw['ankle' + n] = Rw['shin' + n]; Rw['knee' + n] = Rw['thigh' + n] @ root(Rw['thigh' + n].T @ Rw['shin' + n]); Rw['seat' + n] = Rw['hips'] @ root(Rw['hips'].T @ Rw['thigh' + n])
    for f in FING: Rw[f + n] = Rw['hand' + n]
at = {'hips': np.zeros(3)}; HEAD = {b[0]: b[2] for b in BONES}; PAR = {b[0]: b[1] for b in BONES}
for n, p, a, b in BONES[1:]: at[n] = at[p] + Rw[p] @ (J[a] - J[HEAD[p]])
def fold_(p, w): r = np.zeros_like(p, np.float64); [r.__iadd__(w[i][:, None] * ((p - J[HEAD[n]]) @ Rw[n].T + at[n])) for i, n in enumerate(NB) if w[i].any()]; return r
order = np.argsort(-W, 0)[:4]; keep = np.zeros_like(W); np.put_along_axis(keep, order, np.take_along_axis(W, order, 0), 0); W = keep * (keep > .012); W /= W.sum(0); rest = fold_(POS, W); put(lo, rest)
move_ = lambda p, n: at[n] + Rw[n] @ (np.asarray(p) - J[HEAD[n]]) # a point that travels with one bone
# ---------- skeleton, attributes, export
arm = bpy.data.armatures.new('rig'); rig = link(bpy.data.objects.new('rig', arm)); bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
for n, p, a, b in BONES: e = arm.edit_bones.new(n); e.head = at[n].tolist(); e.tail = (at[n] + (Rw[n] @ (J[b] - J[a]) if b else Rw[n] @ np.array([0, 0, .04]))).tolist(); e.parent = arm.edit_bones[p] if p else None
bpy.ops.object.mode_set(mode='OBJECT')
for i, n in enumerate(NB):
    gr = lo.vertex_groups.new(name=n)
    for v_ in np.flatnonzero(W[i]): gr.add([int(v_)], float(W[i, v_]), 'REPLACE')
back = (PID == 0) & (vnorm(lo)[:, 1] > 0) & (POS[:, 2] > 1.0) & (np.abs(POS[:, 0]) < .2); far_ = np.stack([np.where(POS[:, 0] < 0, -9, 9), np.full(len(POS), 9)], 1); num = np.where(back[:, None], np.stack([POS[:, 0] / .082, (POS[:, 2] - 1.318) / .0615], 1), far_) # away to its own side, or slivers of the number show up where the back ends
for name, kind, a in (('_kind', 'FLOAT', KIND), ('_num', 'FLOAT2', num)): t = lo.data.attributes.new(name, kind, 'POINT'); t.data.foreach_set('value' if kind == 'FLOAT' else 'vector', a.astype(np.float32).ravel())
lo.name = 'rider'; lo.data.materials.clear(); lo.data.materials.append(mat('rider')); bpy.data.objects.remove(hi)
# a light one for riders further away, on the same bones and pictures
m = lo.modifiers.new('d', 'DECIMATE'); m.ratio = .24; m.use_symmetry = True; m.symmetry_axis = 'X'; far = link(bpy.data.objects.new('rider_far', bpy.data.meshes.new_from_object(lo.evaluated_get(bpy.context.evaluated_depsgraph_get()), preserve_all_data_layers=True, depsgraph=bpy.context.evaluated_depsgraph_get()))); lo.modifiers.clear(); [far.vertex_groups.new(name=n) for n in NB if n not in far.vertex_groups]; print('FAR', sum(len(p.vertices) - 2 for p in far.data.polygons))
for o in (lo, far): m = o.modifiers.new('a', 'ARMATURE'); m.object = rig; o.parent = rig
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); far.select_set(True); rig.select_set(True); bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'rider.glb'), use_selection=True, export_apply=False, export_yup=True, export_skins=True, export_animations=False, export_image_format='NONE', export_def_bones=False, export_attributes=True, export_vertex_color='NONE'); print('EXPORTED rider', sum(len(p.vertices) - 2 for p in lo.data.polygons), 'triangles', len(lo.data.vertices), 'corners', len(NB), 'bones')
# what the game needs to know: joints, the bar in the fist, the palm, how fingers bend
G = lambda p: [round(float(x), 4) for x in (p[0], p[2], -p[1])]; out = {'joints': {}, 'hands': {}}
for n in ('hips', 'belly', 'chest', 'neck', 'head'): out['joints'][n] = G(at[n])
for s, n in SIDES:
    m = A3(s, 1, 1); hd = 'hand' + n
    for k in ('clav', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot'): out['joints'][k + n] = G(at[k + n])
    out['joints']['toe' + n] = G(at['toes' + n]); fist = (S1['m1'] + HD * .006 - BACKH * .033) * m; pad = (pc - BACKH * .0085) * m; H_ = dict(dir=G(Rw[hd] @ (HD * m)), face=G(Rw[hd] @ (-BACKH * m)), bar=G(move_(fist, hd)), pad=G(move_(pad, hd)), fingers={})
    face = -BACKH * m
    for f in 'imrp':
        d = [nrm(J[f + str(i + 1) + n] - J[f + str(i) + n]) for i in (1, 2, 3)]; ax = nrm(np.cross(HD * m, face)); prev = HD * m
        for i, fist_a in ((1, 84), (2, 106), (3, 64)): now = math.degrees(math.atan2(np.dot(np.cross(prev, d[i - 1]), ax), np.dot(prev, d[i - 1]))); H_['fingers'][f + str(i)] = dict(axis=G(Rw[hd] @ ax), open=round(RAD((-3 if i == 1 else 4) - now), 3), fist=round(RAD(fist_a - now), 3)); prev = d[i - 1]
    T_ = (S1['i2'] - BACKH * .036 - HD * .012) * m
    for i, op, fi in ((1, -6, 24), (2, -8, 34), (3, -6, 46)): jn = J['t' + str(i) + n]; d = nrm(J['t' + str(i + 1) + n] - jn); H_['fingers']['t' + str(i)] = dict(axis=G(Rw[hd] @ nrm(np.cross(d, T_ - jn))), open=round(RAD(op), 3), fist=round(RAD(fi), 3))
    out['hands'][n] = H_
    out['joints']['sole' + n] = G(Rw['foot' + n] @ (A3(math.sin(YAW), -math.cos(YAW), 0) * m)); out['joints']['up' + n] = G(Rw['foot' + n] @ A3(0, 0, 1))
json.dump(out, open(os.path.join(ROOT, 'src', 'data', 'rider.json'), 'w')); print(out['joints'], out['hands']['L']['fingers']['i2'])
bpy.ops.wm.save_as_mainfile(filepath=f'{RAW}/rider.blend', compress=True)
