"""Modelling helpers. Forward is -Y, up is Z (glTF export turns that into +Z forward, +Y up). The rider's left is +X."""
import bpy, bmesh, math, os, json
import numpy as np
from mathutils import Matrix, Vector, Quaternion
from mathutils.bvhtree import BVHTree
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); OUT = os.path.join(ROOT, 'public', 'assets', 'models'); RAW = os.path.join(ROOT, '.cache', 'toys')
os.makedirs(RAW, exist_ok=True)

def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def hexc(h): f = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4; return tuple(f(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5))
def mat(name, color=None, rough=.5, metal=0., emit=0.):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); c = hexc(color or '#888888')
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = emit
    m.diffuse_color = (*c, 1); return m
def link(o): bpy.context.scene.collection.objects.link(o); return o
def mesh(name, v, f, m, smooth=38, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, p)) for p in v], [], [tuple(map(int, x)) for x in f]); me.update(); o = link(bpy.data.objects.new(name, me)); me.materials.append(m)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); shade(o, smooth); return o
def shade(o, angle=38):
    me = o.data; me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if angle < 180: me.set_sharp_from_angle(angle=math.radians(angle))

# ---------- distance fields
class Field:
    """Signed distance on a grid; parts blend smoothly and remember which colour they carry."""
    def __init__(self, lo, hi, vox): self.lo = np.array(lo, np.float32); self.vox = vox; self.n = np.ceil((np.array(hi) - self.lo) / vox).astype(int) + 1; self.d = np.full(self.n, 1.0, np.float32); self.id = np.zeros(self.n, np.uint8)
    def box(self, lo, hi):
        a = np.clip(np.floor((np.array(lo) - self.lo) / self.vox).astype(int), 0, self.n - 1); b = np.clip(np.ceil((np.array(hi) - self.lo) / self.vox).astype(int) + 1, 1, self.n); s = tuple(slice(i, j) for i, j in zip(a, b)); g = np.meshgrid(*[np.arange(i, j, dtype=np.float32) * self.vox + l for i, j, l in zip(a, b, self.lo)], indexing='ij', sparse=False); return s, np.stack(g, -1)
    def add(self, f, lo, hi, id=0, k=.02, sub=False, own=None):
        pad = k + 3 * self.vox; s, p = self.box(np.array(lo) - pad, np.array(hi) + pad); e = f(p); d = self.d[s]
        if sub: h = np.clip(.5 - .5 * (d + e) / max(k, 1e-6), 0, 1); self.d[s] = d * (1 - h) - e * h + k * h * (1 - h); return
        near = e < d if own is None else own(p, e, d); h = np.clip(.5 + .5 * (d - e) / max(k, 1e-6), 0, 1); self.d[s] = d * (1 - h) + e * h - k * h * (1 - h); self.id[s] = np.where(near, id, self.id[s])
    def paint(self, f, lo, hi, id): s, p = self.box(lo, hi); self.id[s] = np.where(f(p, self.id[s]), id, self.id[s])
    def warp(self, f, lo, hi): s, p = self.box(lo, hi); self.d[s] += f(p, self.id[s])
    def mesh(self, name, mats, tris=None, keep_hi=False):
        import openvdb as vdb
        g = vdb.FloatGrid(1.0); g.copyFromArray(self.d); g.transform = vdb.createLinearTransform(voxelSize=self.vox); v, t, q = g.convertToPolygons(isovalue=0., adaptivity=0.); v = np.asarray(v) + self.lo; faces = [tuple(x) for x in np.asarray(t)] + [tuple(x) for x in np.asarray(q)]; a, b, c = (v[[f[i] for f in faces]] for i in range(3)); flip = (np.cross(b - a, c - a) * (a - v.mean(0))).sum() < 0; faces = [f[::-1] for f in faces] if flip else faces; print(name, 'flipped' if flip else 'ok')
        me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], faces); me.update(); o = link(bpy.data.objects.new(name, me)); [me.materials.append(m) for m in mats]; me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); return o
    def ids_at(self, p): i = np.clip(np.round((np.asarray(p) - self.lo) / self.vox).astype(int), 0, self.n - 1); return self.id[i[:, 0], i[:, 1], i[:, 2]]
L = lambda v: np.sqrt((v * v).sum(-1))
def caps(a, b, r0, r1=None): # tapered limb
    a, b = np.array(a, np.float32), np.array(b, np.float32); r1 = r0 if r1 is None else r1; ab = b - a; q = float(ab @ ab); return lambda p: (lambda t: L(p - a - ab * t[..., None]) - (r0 + (r1 - r0) * t))(np.clip(((p - a) @ ab) / q, 0, 1)), np.minimum(a, b) - max(r0, r1), np.maximum(a, b) + max(r0, r1)
def ell(c, r, rot=None):
    c, r = np.array(c, np.float32), np.array(r, np.float32); R = None if rot is None else np.array(rot, np.float32)
    def f(p): q = p - c; q = q if R is None else q @ R; k0 = L(q / r); k1 = L(q / (r * r)); return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
    m = float(r.max()) if R is not None else r; return f, c - m, c + m
def rbox(c, h, r, rot=None):
    c, h = np.array(c, np.float32), np.array(h, np.float32); R = None if rot is None else np.array(rot, np.float32)
    def f(p): q = p - c; q = q if R is None else q @ R; a = np.abs(q) - h + r; return L(np.maximum(a, 0)) + np.minimum(a.max(-1), 0) - r
    m = float(L(h)) if R is not None else h; return f, c - m, c + m
def tor(c, R, r, axis=2, squash=1.):
    c = np.array(c, np.float32); o = [i for i in range(3) if i != axis]
    def f(p): q = p - c; a = np.sqrt(q[..., o[0]] ** 2 + q[..., o[1]] ** 2) - R; return np.sqrt(a * a + (q[..., axis] / squash) ** 2) - r
    e = np.full(3, R + r); e[axis] = r * squash; return f, c - e, c + e

def decimate(o, tris):
    n = sum(len(p.vertices) - 2 for p in o.data.polygons); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / n); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me; me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); return o
def copy(o, name): c = bpy.data.objects.new(name, o.data.copy()); return link(c)

# ---------- hard parts
def tube(pts, r, m, seg=10, name='tube', bend=6, closed=False, cap=True):
    """Pipe through points; corners are rounded with a spline."""
    P = [Vector(p) for p in pts]; path = []
    if bend and len(P) > 2:
        n = len(P); rng = range(n) if closed else range(n - 1)
        for i in rng:
            p0, p1, p2, p3 = (P[(i - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]) if closed else (P[max(0, i - 1)], P[i], P[i + 1], P[min(n - 1, i + 2)])
            for k in range(bend): t = k / bend; path.append(((p1 * 2) + (p2 - p0) * t + (p0 * 2 - p1 * 5 + p2 * 4 - p3) * t * t + (p1 * 3 - p0 - p2 * 3 + p3) * t ** 3) * .5)
        if not closed: path.append(P[-1])
    else: path = P
    n = len(path); v, f = [], []; T = [(path[(i + 1) % n] - path[i - 1] if closed else path[min(n - 1, i + 1)] - path[max(0, i - 1)]).normalized() for i in range(n)]; N = T[0].orthogonal().normalized(); rr = r if callable(r) else (lambda t: r)
    for i in range(n):
        if i: N = (T[i - 1].rotation_difference(T[i]) @ N).normalized()
        B = T[i].cross(N); R = rr(i / max(1, n - 1)); v += [path[i] + (N * math.cos(a) + B * math.sin(a)) * R for a in (k / seg * 2 * math.pi for k in range(seg))]
    for i in range(n if closed else n - 1):
        for k in range(seg): a, b = i * seg + k, i * seg + (k + 1) % seg; c, d = ((i + 1) % n) * seg + k, ((i + 1) % n) * seg + (k + 1) % seg; f.append((a, b, d, c))
    if not closed and cap: f += [tuple(range(seg))[::-1], tuple(range((n - 1) * seg, n * seg))]
    o = mesh(name, v, f, m, 50); p = o.data.polygons; k = min(range(len(p)), key=lambda i: (p[i].center - (path[0] + path[1]) / 2).length if len(p[i].vertices) == 4 else 9e9); c = (path[0] + path[1]) / 2; o.data.flip_normals() if p[k].normal.dot(p[k].center - c) < 0 else None; return o
def lathe(prof, m, seg=36, axis='X', at=(0, 0, 0), name='lathe', smooth=38, closed=False):
    """prof: (along the axis, radius) pairs."""
    v, f = [], []; n = len(prof)
    for k in range(seg):
        a = k / seg * 2 * math.pi; c, s = math.cos(a), math.sin(a)
        for x, r in prof: v.append({'X': (x, r * c, r * s), 'Y': (r * c, x, r * s), 'Z': (r * c, r * s, x)}[axis])
    for k in range(seg):
        for i in range(n if closed else n - 1): a, b = k * n + i, k * n + (i + 1) % n; c, d = ((k + 1) % seg) * n + i, ((k + 1) % seg) * n + (i + 1) % n; f.append((a, b, d, c))
    o = mesh(name, v, f, m, smooth); o.data.transform(Matrix.Translation(at)); return o
def block(c, size, m, bevel=.006, rot=None, name='block', seg=2):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=min(bevel, min(size) * .45), segments=seg, affect='EDGES', profile=.6)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(m); o = link(bpy.data.objects.new(name, me)); R = Matrix.Identity(4) if rot is None else (Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')); me.transform(Matrix.Translation(c) @ R); shade(o, 40); return o
def loft(rings, m, name='loft', cap=True, smooth=60, closed=True):
    """rings: lists of points with the same count."""
    n = len(rings[0]); v = [p for r in rings for p in r]; f = []
    for i in range(len(rings) - 1):
        for k in range(n if closed else n - 1): f.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
    if cap: f += [tuple(range(n))[::-1], tuple(range((len(rings) - 1) * n, len(rings) * n))]
    return mesh(name, v, f, m, smooth)
def solid(o, t):
    m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = t; m.offset = -1; me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me; shade(o, 45); return o
def join(name, objs, origin=(0, 0, 0), parent=None):
    objs = [o for o in objs if o]; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; o.data.transform(Matrix.Translation(-Vector(origin))); o.location = origin
    if parent: o.parent = parent; o.location = Vector(origin) - parent.location if not parent.parent else Vector(origin) - parent.matrix_world.translation
    bpy.context.view_layer.update(); return o
def turn(o, axis, angle, at=(0, 0, 0)): o.data.transform(Matrix.Translation(at) @ Matrix.Rotation(angle, 4, axis) @ Matrix.Translation(-Vector(at))); return o
def move(o, d): o.data.transform(Matrix.Translation(d)); return o
def mirror(o): c = copy(o, o.name + '_m'); c.data.transform(Matrix.Scale(-1, 4, (1, 0, 0))); c.data.flip_normals(); return c

def wheel(R, W, tyre, rim, hub, style='slick', spokes=0, rimR=None, seg=40, at=(0, 0, 0)):
    """Tyre with rounded shoulders, rim with a dished face, hub with bolts. Axis along X, centre at `at`."""
    r = rimR or R * .62; b = min(W * .22, (R - r) * .55); parts = []; pr = [(-W / 2 * .86, r * .97), (-W / 2, r + (R - r) * .35), (-W / 2, R - b), (-W / 2 + b * .3, R - b * .3), (-W / 2 + b, R), (0, R * 1.004), (W / 2 - b, R), (W / 2 - b * .3, R - b * .3), (W / 2, R - b), (W / 2, r + (R - r) * .35), (W / 2 * .86, r * .97)]
    t = lathe(pr, tyre, seg, name='tyre', smooth=60); parts.append(t)
    if style == 'groove':
        for x in (-W * .24, 0, W * .24): parts.append(lathe([(x - W * .03, R * 1.006), (x - W * .03, R * .975), (x + W * .03, R * .975), (x + W * .03, R * 1.006)], mat('dark', '#0b0b0c', .9), seg, name='g'))
    if style == 'knob':
        n = int(2 * math.pi * R / .034)
        for i in range(n):
            a = i / n * 2 * math.pi
            for j, x in enumerate((-W * .3, W * .02, W * .33)): o = block((x, 0, R + .004), (W * .24, .017, .016), tyre, .003, seg=1); parts.append(turn(o, 'X', a + (j % 2) * math.pi / n))
    f = W / 2 * .8; parts.append(lathe([(-f, r * .99), (-f, r * .9), (-f * .75, r * .86), (-f * .7, r * .8)] + ([] if spokes else [(-f * .25, r * .55), (-f * .3, r * .28), (-f * .62, r * .24), (-f * .62, 0.0001)]), rim, seg, name='rimL', smooth=30)); parts.append(lathe([(f, r * .99), (f, r * .9), (f * .75, r * .86), (f * .7, r * .8)] + ([(-f * .7, r * .8)] if spokes else [(f * .25, r * .55), (f * .3, r * .28), (f * .62, r * .24), (f * .62, 0.0001)]), rim, seg, name='rimR', smooth=30))
    if spokes:
        parts.append(lathe([(-W * .55, .0001), (-W * .55, r * .1), (-W * .42, r * .16), (-W * .36, r * .09), (W * .36, r * .09), (W * .42, r * .16), (W * .55, r * .1), (W * .55, .0001)], hub, 20, name='hub'))
        for i in range(spokes): a = i / spokes * 2 * math.pi; sd = 1 if i % 2 else -1; tw = (.34 if i % 4 < 2 else -.34); parts.append(tube([(sd * W * .4, math.cos(a + tw) * r * .13, math.sin(a + tw) * r * .13), (sd * W * .06, math.cos(a) * r * .84, math.sin(a) * r * .84)], max(.0011, R * .006), hub, 5, bend=0, cap=False))
    else:
        for i in range(5):
            a = i / 5 * 2 * math.pi
            for sd in (-1, 1): parts.append(lathe([(0, .0001), (0, r * .045), (sd * r * .06, r * .045), (sd * r * .06, .0001)], hub, 6, at=(sd * f * .3, math.cos(a) * r * .38, math.sin(a) * r * .38), name='bolt'))
    for p in parts: p.data.transform(Matrix.Translation(at))
    return parts
def bake(hi, lo, size, name, ids=None, cage=.012, uv=True):
    """Detail of `hi` as a normal map (with shading in blue) and a colour-number picture for `lo`."""
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 24
    try: p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices(); [setattr(d, 'use', d.type == 'OPTIX') for d in p.devices]; s.cycles.device = 'GPU'
    except Exception as e: print('CPU', e)
    if uv: bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.006); bpy.ops.object.mode_set(mode='OBJECT')
    out = {}
    for kind in ('NORMAL', 'AO', 'EMIT') if ids else ('NORMAL', 'AO'):
        img = bpy.data.images.new(name + kind, size, size, float_buffer=False); img.colorspace_settings.name = 'Non-Color'; keep = list(lo.data.materials); m = bpy.data.materials.new('b'); m.use_nodes = True; n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n; pm = [p.material_index for p in lo.data.polygons]; lo.data.materials.clear(); lo.data.materials.append(m)
        bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo; s.render.bake.use_selected_to_active = True; s.render.bake.cage_extrusion = cage; s.render.bake.max_ray_distance = cage * 2.2; s.render.bake.margin = max(6, size // 160); bpy.ops.object.bake(type=kind)
        a = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(a); out[kind] = a.reshape(size, size, 4)[..., :3]; lo.data.materials.clear(); [lo.data.materials.append(k) for k in keep]; lo.data.polygons.foreach_set('material_index', pm)
    def save(a, f): i = bpy.data.images.new('s', size, size); i.colorspace_settings.name = 'Non-Color'; b = np.ones((size, size, 4), np.float32); b[..., :3] = a; i.pixels.foreach_set(b.ravel()); i.file_format = 'PNG'; i.filepath_raw = f; i.save()
    save(np.dstack([out['NORMAL'][..., 0], out['NORMAL'][..., 1], out['AO'][..., 0]]), f'{RAW}/{name}_n.png'); ids and save(out['EMIT'], f'{RAW}/{name}_m.png')
def tri(a, b, c, r):
    """Flat triangle with round edges: fins, ears, feathers."""
    a, b, c = (np.array(v, np.float32) for v in (a, b, c)); n = np.cross(b - a, a - c); d2 = lambda v: (v * v).sum(-1); rr = max(r) if isinstance(r, tuple) else r
    def f(p):
        out = np.full(p.shape[:-1], 9e9, np.float32); inside = np.ones(p.shape[:-1], bool)
        for u, v in ((a, b), (b, c), (c, a)): e = v - u; q = p - u; inside &= (q @ np.cross(e, n)) >= 0; out = np.minimum(out, d2(q - e * np.clip((q @ e) / (e @ e), 0, 1)[..., None]))
        o = np.sqrt(np.where(inside, ((p - a) @ n) ** 2 / (n @ n), out)); return o - (r if not isinstance(r, tuple) else r[0] + (r[1] - r[0]) * np.clip(((p - a) @ (c - a)) / ((c - a) @ (c - a)), 0, 1)) # a tuple: thickness at a and at c
    s = np.stack([a, b, c]); return f, s.min(0) - rr, s.max(0) + rr
def prism(pts, y0, y1):
    """Straight hole or plate along Y with a convex outline of (x, z) points."""
    P = np.array(pts, np.float32); c = P.mean(0); e = np.roll(P, -1, 0) - P; n = np.stack([e[:, 1], -e[:, 0]], 1); n /= np.linalg.norm(n, axis=1)[:, None]; n *= np.where(((P - c) * n).sum(1) < 0, -1, 1)[:, None]
    return (lambda p: np.maximum(np.max([(p[..., 0] - q[0]) * m[0] + (p[..., 2] - q[1]) * m[1] for q, m in zip(P, n)], 0), np.abs(p[..., 1] - (y0 + y1) / 2) - abs(y1 - y0) / 2)), np.array((P[:, 0].min(), min(y0, y1), P[:, 1].min())), np.array((P[:, 0].max(), max(y0, y1), P[:, 1].max()))
def divide(o, g, inside, m):
    """A clean colour border: cuts the faces along g(point) = 0 and gives those with g < 0 the material m; `inside` limits where."""
    bm = bmesh.new(); bm.from_mesh(o.data); o.data.materials.append(m); k = len(o.data.materials) - 1; val = {v: g(v.co) for v in bm.verts}; new = set()
    for e in list(bm.edges):
        a, b = e.verts; x, y = val[a], val[b]
        if x * y < 0 and inside(e.verts[0].co):
            f = x / (x - y)
            if .02 < f < .98: _, v = bmesh.utils.edge_split(e, a, f); val[v] = 0; new.add(v)
    for f in list(bm.faces):
        c = [v for v in f.verts if v in new]
        if len(c) == 2 and not any(set(e.verts) == set(c) for e in f.edges): bmesh.utils.face_split(f, c[0], c[1])
    for f in bm.faces:
        s = sum(val.get(v, 0) for v in f.verts)
        if s < 0 and inside(f.calc_center_median()): f.material_index = k
    bm.to_mesh(o.data); bm.free(); return o
def blob(name, lo, hi, vox, parts, mats, tris):
    """Soft shape out of (primitive, material number, blend, cut away) parts."""
    F = Field(lo, hi, vox)
    for q in parts: prim, i, k, sub = list(q) + [0, .02, False][len(q) - 1:]; F.add(*prim, k=k, id=i, sub=sub)
    o = decimate(F.mesh(name, mats), tris); c = np.empty(len(o.data.polygons) * 3, np.float32); o.data.polygons.foreach_get('center', c); o.data.polygons.foreach_set('material_index', F.ids_at(c.reshape(-1, 3)).astype(np.int32)) if len(mats) > 1 else None; o.data.update(); return o
def flow(o, at, far, power=1.4):
    """Cloth and hair that move in the wind: how much, by the distance from where they are fixed (kept in the picture place). The material's name has to end in _flow."""
    l = o.data.uv_layers.new(name='UVMap') if not o.data.uv_layers else o.data.uv_layers[0]; A = Vector(at)
    for q in o.data.loops: d = min(1, (o.data.vertices[q.vertex_index].co - A).length / far); l.data[q.index].uv = (d ** power, 0)
    return o
# ---------- small parts for hats and costumes
PI = math.pi; sin, cos = math.sin, math.cos
def ring(z, a, b, n=48, y=0., f=None): # ellipse; f(angle) -> (outwards, up). The front is at angle -90 degrees
    r = []
    for k in range(n): t = k / n * 2 * PI; d, h = f(t) if f else (0, 0); r.append(((a + d) * cos(t), y + (b + d) * sin(t), z + h))
    return r
def by(o, mats, fn): o.data.materials.clear(); [o.data.materials.append(m) for m in mats]; [setattr(p, 'material_index', int(fn(p.center))) for p in o.data.polygons]; return o
def aim(o, d, at=(0, 0, 0)): o.data.transform(Matrix.Translation(at) @ Vector((1, 0, 0)).rotation_difference(Vector(d)).to_matrix().to_4x4()); return o # a lathe along X, turned towards d
def scale(o, s): o.data.transform(Matrix.Diagonal((*s, 1))); return o
def ball(at, r, m, seg=14): return lathe([(-r * cos(k / 8 * PI), max(.0001, r * sin(k / 8 * PI))) for k in range(9)], m, seg, 'Z', at, 'ball', 80)
def strip(pts, wide, m, thick=.004, side=(1, 0, 0)): # a band along points; wide: number or f(0-1)
    P = [Vector(p) for p in pts]; n = len(P); S = Vector(side).normalized(); w = wide if callable(wide) else (lambda t: wide); v = []
    for i, p in enumerate(P): v += [p - S * w(i / (n - 1)) / 2, p + S * w(i / (n - 1)) / 2]
    return solid(mesh('strip', v, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(n - 1)], m, 60), thick)
def path(pts, n=8): # smooth line through points
    P = [Vector(p) for p in pts]; o = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        for k in range(n): t = k / n; o.append(((p1 * 2) + (p2 - p0) * t + (p0 * 2 - p1 * 5 + p2 * 4 - p3) * t * t + (p1 * 3 - p0 - p2 * 3 + p3) * t ** 3) * .5)
    return o + [P[-1]]
def fur(c, a, b, r, m, n=40, z=.0, seed=1): # a fluffy roll round the head
    rnd = np.random.RandomState(seed); return blob('fur', (c[0] - a - r * 2, c[1] - b - r * 2, c[2] - r * 2), (c[0] + a + r * 2, c[1] + b + r * 2, c[2] + r * 2), .004, [(ell((c[0] + a * cos(k / n * 2 * PI), c[1] + b * sin(k / n * 2 * PI), c[2] + rnd.uniform(-1, 1) * r * .25), np.array((1, 1, 1)) * r * rnd.uniform(.8, 1.08)), 0, .008) for k in range(n)], [m], 2600)
def rot3x(a): return np.array([[1, 0, 0], [0, cos(a), -sin(a)], [0, sin(a), cos(a)]])
def scale3(o, s, at): o.data.transform(Matrix.Translation(at) @ Matrix.Diagonal((*s, 1))); return o
def star(at, r, d, m, inner=.42, n=5):
    v = [(.0, 0, 0)] + [((r if k % 2 == 0 else r * inner) * sin(k / n * PI), 0, (r if k % 2 == 0 else r * inner) * cos(k / n * PI)) for k in range(n * 2)]; v += [(0, -.0035, 0)]; f = [(11 if n == 5 else 2 * n + 1, 1 + k, 1 + (k + 1) % (2 * n)) for k in range(2 * n)] + [(0, 1 + (k + 1) % (2 * n), 1 + k) for k in range(2 * n)]; o = mesh('star', v, f, m, 20); o.data.transform(Matrix.Translation(at) @ Vector((0, -1, 0)).rotation_difference(Vector(d)).to_matrix().to_4x4()); return o
def outward(o, c, sign=1):
    """Turns an open shell so that it faces away from the point c (sign 1) or towards it (-1)."""
    if sum((p.center - Vector(c)).dot(p.normal) * p.area for p in o.data.polygons) * sign < 0: o.data.flip_normals()
    return o
def tree(objs):
    v, f = [], []
    for o in objs: n = len(v); v += [o.matrix_world @ q.co for q in o.data.vertices]; f += [[i + n for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(v, f)
CELLS = json.load(open(os.path.join(ROOT, 'tools', 'assets', 'stickers.json')))
def decal(on, at, right, up, size, what, base=None, n=None, off=.0012, m=None, trim=False):
    """A sticker that follows the surface of the objects `on`. right, up: as the reader sees it; what: a name in stickers.json, 'number' (the race number) or None (plain colour m); trim: leave out what hangs over the edge."""
    R, U = Vector(right).normalized(), Vector(up).normalized(); U = (U - R * U.dot(R)).normalized(); O = R.cross(U); T = tree(on if isinstance(on, (list, tuple)) else [on]); nx, ny = n or (max(2, round(size[0] / .025)), max(2, round(size[1] / .025))); v, uv, miss = [], [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            s, t = i / nx, j / ny; h = T.ray_cast(Vector(at) + R * (s - .5) * size[0] + U * (t - .5) * size[1] + O * .4, -O, .8); miss += [(s, t)] if h[0] is None else []; v.append(None if h[0] is None else h[0] + (h[1] if h[1].dot(O) > 0 else -h[1]) * off); c = CELLS.get(what, (0, 0, 8, 8)); uv.append(((c[0] + s * c[2]) / 8, 1 - (c[1] + (1 - t) * c[3]) / 8))
    if miss and not trim: raise SystemExit(f'sticker {what} at {at} hangs over the edge: {miss[:4]} ({len(miss)})')
    me = bpy.data.meshes.new('decal'); quads = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]; keep = sorted({k for q in quads if all(v[k] is not None for k in q) for k in q}); to = {k: i for i, k in enumerate(keep)}; quads = [tuple(to[k] for k in q) for q in quads if all(k in to for k in q)]; v = [v[k] for k in keep]; uv = [uv[k] for k in keep]; me.from_pydata(v, [], quads); me.update(); l = me.uv_layers.new(name='UVMap')
    for k, q in enumerate(me.loops): l.data[k].uv = uv[q.vertex_index]
    col = tuple(next(x for x in base.node_tree.nodes if x.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value)[:3] if base else (0, 0, 0); mt = m or (mat('plate_' + (base.name.split('_')[0] if base else 'white'), '#f4f2ec', .32) if what == 'number' else mat('sticker_' + (base.name.split('_')[0] if base else 'paint'), '#141416', .32)); me.materials.append(mt); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); return link(bpy.data.objects.new('decal', me))
def corners(nodes, reach=.32, rays=40):
    """How much of the sky every point sees, 0-1: dark in the corners. Wheels turn, so they only count themselves."""
    every = tree(nodes); g = (1 + 5 ** .5) / 2; D = [(math.sqrt(1 - z * z) * math.cos(a), math.sqrt(1 - z * z) * math.sin(a), z) for z, a in ((math.sqrt(1 - (i + .5) / rays), 2 * math.pi * i / g) for i in range(rays))]
    for o in nodes:
        T = tree([o]) if o.name[0] in 'wc' else every; me = o.data; M = o.matrix_world; val = np.ones(len(me.vertices), np.float32)
        def see(p, n):
            t = n.orthogonal().normalized(); b = n.cross(t); p = M @ p + n * .003; hid = 0.
            for x, y, z in D: h = T.ray_cast(p, t * x + b * y + n * z, reach); hid += 0. if h[0] is None else 1 - (h[3] / reach) ** .7
            return 1 - hid / rays
        for i, q in enumerate(me.vertices): val[i] = see(q.co, q.normal)
        mid = {} # long edges (pipes that end inside something): what the middle sees counts too
        for d in me.edges:
            a, b = (me.vertices[k] for k in d.vertices)
            if (a.co - b.co).length > .07 and min(val[a.index], val[b.index]) < .5:
                n = a.normal + b.normal; w = (b.co - a.co).normalized(); n -= w * n.dot(w)
                if n.length > .2: k = see((a.co + b.co) / 2, n.normalized()); mid.setdefault(a.index, []).append(k); mid.setdefault(b.index, []).append(k)
        for i, k in mid.items(): val[i] = max(val[i], .85 * max(k))
        e = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); s, c = val.copy(), np.ones(len(val)); np.add.at(s, e[:, 0], val[e[:, 1]]); np.add.at(s, e[:, 1], val[e[:, 0]]); np.add.at(c, e[:, 0], 1); np.add.at(c, e[:, 1], 1); a = me.attributes.new('_ao', 'FLOAT', 'POINT'); a.data.foreach_set('value', (.5 * val + .5 * s / c).astype(np.float32))
def show(o, colors):
    """Gives each polygon of a detailed mesh a flat glowing colour by number, for baking."""
    o.data.materials.clear()
    for c in colors: m = bpy.data.materials.new('id'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*c, 1); u = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(e.outputs[0], u.inputs[0]); o.data.materials.append(m)
def export(name, objs):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), use_selection=True, export_apply=True, export_yup=True, export_skins=True, export_animations=False, export_image_format='NONE', export_def_bones=False, export_attributes=True); print('EXPORTED', name, sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs if o.type == 'MESH'), 'triangles')
def slim(name):
    """Packs a vehicle file tighter: directions and sky in bytes, picture places only where there is a picture."""
    import struct
    f = os.path.join(OUT, name + '.glb'); b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]; out, views, acc = bytearray(), [], []; T = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}; W = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}
    def read(i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; assert 'byteStride' not in v; return a, np.frombuffer(B, T[a['componentType']], a['count'] * W[a['type']], v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], -1)
    def put(a, x, target, **new):
        while len(out) % 4: out.append(0)
        views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': x.nbytes, 'target': target} | ({'byteStride': 4} if x.dtype in (np.int8, np.uint8) else {})); out.extend(x.tobytes()); acc.append({k: v for k, v in a.items() if k in ('count', 'type', 'min', 'max', 'componentType')} | {'bufferView': len(views) - 1} | new); return len(acc) - 1
    for m in j['meshes']:
        for p in m['primitives']:
            A = p['attributes']; new = {}
            for k in A:
                a, x = read(A[k])
                if k == 'NORMAL': q = np.zeros((len(x), 4), np.int8); q[:, :3] = np.round(x * 127); new[k] = put(a, q, 34962, componentType=5120, normalized=True)
                elif k == '_AO': q = np.zeros((len(x), 4), np.uint8); q[:, 0] = np.round(np.clip(x[:, 0], 0, 1) * 255); a = {k2: v for k2, v in a.items() if k2 not in ('min', 'max')}; new[k] = put(a, q, 34962, componentType=5121, normalized=True)
                elif k == 'TEXCOORD_0' and j['materials'][p['material']]['name'].split('_')[0] not in ('plate', 'sticker') and not j['materials'][p['material']]['name'].endswith('_flow'): continue
                else: new[k] = put(a, x, 34962)
            a, x = read(p['indices']); p['attributes'] = new; p['indices'] = put(a, x, 34963)
    while len(out) % 4: out.append(0)
    j.update(accessors=acc, bufferViews=views, buffers=[{'byteLength': len(out)}]); j['extensionsUsed'] = sorted({*j.get('extensionsUsed', []), 'KHR_mesh_quantization'}); j['extensionsRequired'] = sorted({*j.get('extensionsRequired', []), 'KHR_mesh_quantization'}); t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    open(f, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(out)) + struct.pack('<II', len(t), 0x4E4F534A) + t + struct.pack('<II', len(out), 0x004E4942) + out); print('SLIM', name, len(b) // 1024, '->', (28 + len(t) + len(out)) // 1024, 'kB')
def preview(path, target=(0, 0, .5), dist=3.2, angles=((35, 18),), res=(900, 700)):
    """Quick picture for checking the model."""
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 40; s.cycles.use_denoising = True
    try: p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices(); [setattr(d, 'use', d.type == 'OPTIX') for d in p.devices]; s.cycles.device = 'GPU'
    except Exception: pass
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .62, .72, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 3.4; l.angle = .05; lo = link(bpy.data.objects.new('sun', l)); lo.rotation_euler = (math.radians(48), 0, math.radians(-40)); g = mesh('floor', [(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [(0, 1, 2, 3)], mat('floorprev', '#6b6d70', .9)); c = link(bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))); s.camera = c; c.data.lens = 55; s.render.resolution_x, s.render.resolution_y = res; s.view_settings.view_transform = 'AgX'; t = Vector(target)
    for i, (a, e) in enumerate(angles): a, e = math.radians(a), math.radians(e); d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))); c.location = t + d * dist; c.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = f'{path}_{i}.png'; bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(g); bpy.data.objects.remove(lo); bpy.data.objects.remove(c)
