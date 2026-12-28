"""Turns one scanned tree into game assets: a light mesh (trunk + leaf cards) and eight views for the distance.
blender -b -P tools/blender/trees.py -- <key>      raw pictures go to .cache/trees, tools/assets/foliage.py packs them."""
import bpy, bmesh, math, os, sys, json
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); PH = os.path.join(ROOT, '.cache', 'ph', 'models'); RAW = os.path.join(ROOT, '.cache', 'trees'); OUT = os.path.join(ROOT, 'public', 'assets', 'models')
# full: detailed object for pictures, wood: trunk for the mesh (triangles), mesh: use this object as it is, cards: number of leaf clusters
TREES = dict(
    fir=dict(src='fir_sapling_medium', full='fir_sapling_medium_a_LOD0', mesh='fir_sapling_medium_b_LOD2', cell=(256, 512)),
    spruce=dict(src='fir_tree_01', full='fir_tree_01_a_LOD0', wood=('fir_tree_01_trunk_a', 420), cards=190, conifer=True, cell=(256, 512)),
    oak=dict(src='jacaranda_tree', full='jacaranda_tree_LOD0', wood=('jacaranda_tree_trunk_LOD1', 1300), cards=230, cell=(512, 512)),
    elm=dict(src='tree_small_02', full='tree_small_02_LOD0', wood=('tree_small_02_trunk', 700), cards=130, cell=(512, 512)),
    olive=dict(src='island_tree_01', full='island_tree_01_LOD0', wood=('island_tree_01_geometry_nodes', 1100), cards=150, cell=(512, 512)),
    bush=dict(src='searsia_burchellii', full='searsia_burchellii_medium_LOD0', cards=46, cell=(256, 256)),
    shrub=dict(src='searsia_lucida', full='searsia_lucida_a_LOD0', cards=40, cell=(256, 256)),
    quiver=dict(src='quiver_tree_02', full='quiver_tree_02_LOD0', mesh='quiver_tree_02_LOD3', cell=(256, 512)),
    cypress=dict(src='fir_sapling_medium', full=None, cell=(256, 512)),
)

def tex(folder, name, what):
    d = os.path.join(folder, 'textures')
    for n in (name, name.replace('_leaves', '').replace('_twigs', '') if what != 'alpha' or name.endswith(('_leaves', '_twigs')) else name):
        for f in sorted(os.listdir(d)):
            if f.startswith(f'{n}_{what}_1k'): return os.path.join(d, f)

def paint(mat, folder, mode):
    """Flat material that shows colour, normal or shading, cut out with the leaf mask."""
    name = mat.name.split('.')[0]; mat.use_nodes = True; t = mat.node_tree; t.nodes.clear(); L = t.links; N = t.nodes.new
    out = N('ShaderNodeOutputMaterial'); em = N('ShaderNodeEmission'); geo = N('ShaderNodeNewGeometry'); d = tex(folder, name, 'diff') or tex(folder, name.replace('_dead', ''), 'diff'); a = tex(folder, name, 'alpha')
    if mode == 'c' and d: i = N('ShaderNodeTexImage'); i.image = bpy.data.images.load(d, check_existing=True); L.new(i.outputs[0], em.inputs[0])
    elif mode == 'c': em.inputs[0].default_value = (.1, .07, .05, 1)
    elif mode == 'n':
        m = N('ShaderNodeVectorMath'); m.operation = 'MULTIPLY_ADD'; m.inputs[1].default_value = m.inputs[2].default_value = (.5, .5, .5); vt = N('ShaderNodeVectorTransform'); vt.vector_type = 'NORMAL'; vt.convert_from = 'WORLD'; vt.convert_to = 'CAMERA'; L.new(geo.outputs['Normal'], vt.inputs[0]); L.new(vt.outputs[0], m.inputs[0]); L.new(m.outputs[0], em.inputs[0])
    else: ao = N('ShaderNodeAmbientOcclusion'); ao.samples = 12; ao.inputs['Distance'].default_value = 1.6; L.new(ao.outputs['AO'], em.inputs[0])
    if a:
        i = N('ShaderNodeTexImage'); i.image = bpy.data.images.load(a, check_existing=True); i.image.colorspace_settings.name = 'Non-Color'; mix = N('ShaderNodeMixShader'); tr = N('ShaderNodeBsdfTransparent')
        L.new(i.outputs[0], mix.inputs[0]); L.new(tr.outputs[0], mix.inputs[1]); L.new(em.outputs[0], mix.inputs[2]); L.new(mix.outputs[0], out.inputs[0])
    else: L.new(em.outputs[0], out.inputs[0])

def setup():
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = False; s.cycles.transparent_max_bounces = 48; s.render.film_transparent = True; s.cycles.filter_width = 1.0
    try:
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices(); [setattr(d, 'use', d.type == 'OPTIX') for d in p.devices]; s.cycles.device = 'GPU'
    except Exception as e: print('CPU', e)
    s.view_settings.view_transform = 'Standard'; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.clip_end = 500; return s, cam

def shoot(s, cam, obj, folder, path, center, direction, size, res, up=(0, 0, 1)):
    d = Vector(direction).normalized(); z = d; x = Vector(up).cross(z).normalized(); y = z.cross(x); m = Matrix((x, y, z)).transposed().to_4x4(); m.translation = Vector(center) + d * 60; cam.matrix_world = m
    s.render.resolution_x, s.render.resolution_y = res; s.render.resolution_percentage = 100; cam.data.ortho_scale = max(size[0], size[1] * 1.0) if res[0] >= res[1] else size[1]
    cam.data.sensor_fit = 'HORIZONTAL' if res[0] >= res[1] else 'VERTICAL'
    for mode in 'cna':
        for mt in obj.data.materials: paint(mt, folder, mode)
        s.view_settings.view_transform = 'Standard' if mode == 'c' else 'Raw'; s.render.filepath = f'{path}_{mode}.png'; bpy.ops.render.render(write_still=True)

def only(obj):
    for o in bpy.data.objects:
        if o.type != 'CAMERA': o.hide_render = o.name != obj.name
    if obj.name not in bpy.context.scene.collection.all_objects: bpy.context.scene.collection.objects.link(obj)
    for c in bpy.data.collections: c.hide_render = False
    obj.hide_render = False; obj.hide_viewport = False

def copy_part(obj, keep, name):
    """A new object from the faces whose index is in `keep`."""
    me = obj.data.copy(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f, k in zip(bm.faces, keep) if not k], context='FACES'); bm.to_mesh(me); bm.free(); return o

def reduce(o, tris):
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > tris: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n; m.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me; return o

def kmeans(p, k, rnd):
    c = p[rnd.choice(len(p), k, replace=False)]
    for _ in range(9):
        lab = np.concatenate([((q[:, None] - c[None]) ** 2).sum(2).argmin(1) for q in np.array_split(p, max(1, len(p) // 4000))]); c = np.array([p[lab == i].mean(0) if (lab == i).any() else c[i] for i in range(k)])
    return c, lab

def cards(spots, name, rnd, conifer):
    """spots: (centre, half size, normal, picture 0-3, outward). Each becomes two crossed quads that share one soft normal."""
    v, f, uv, no = [], [], [], []
    for c, r, n, pic, out in spots:
        u0, v0 = (pic % 2) * .5, .5 - (pic // 2) * .5
        if conifer: a = Vector(out).normalized(); planes = [(a, a.cross(Vector((0, 0, 1))).normalized()), (a, Vector((0, 0, 1)))]
        else:
            q = Vector(rnd.normal(size=3)); a = Vector(n).cross(q).normalized(); b = Vector(n).cross(a).normalized(); planes = [(a, b), ((a + Vector(n) * .9).normalized(), b * -1)]
        for a, b in planes:
            i = len(v); b = (b - a * a.dot(b)).normalized()
            for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)): v.append(Vector(c) + a * sx * r + b * sy * r); uv.append((u0 + .25 + sx * .245, v0 + .25 + sy * .245)); no.append(n)
            f.append((i, i + 1, i + 2, i + 3))
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); l = me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', np.array(uv, np.float32).ravel()); me.polygons.foreach_set('use_smooth', [True] * len(f)); me.normals_split_custom_set([tuple(x) for x in no]); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def main(key):
    t = TREES[key]; folder = os.path.join(PH, t['src']); os.makedirs(RAW, exist_ok=True); rnd = np.random.default_rng(5)
    bpy.ops.wm.open_mainfile(filepath=os.path.join(folder, t['src'] + '.blend')); s, cam = setup(); info = dict(key=key); parts = []
    if key == 'cypress': # no scan for this one: a slim crown made from fir sprays
        src = bpy.data.objects['fir_sapling_medium_a_LOD0']; H = 9.
        co = np.empty(len(src.data.vertices) * 3); src.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3); mid = np.array([p.center[:] for p in src.data.polygons]); near = np.linalg.norm(mid - np.array([1.2, 0, 3.4]), axis=1)
        for i, (px, pz) in enumerate(((1.1, 3.), (-1.1, 3.6), (.9, 4.4), (-.8, 5.))): o = copy_part(src, (np.abs(mid[:, 0] - px) < .75) & (np.abs(mid[:, 2] - pz) < .75) & (np.abs(mid[:, 1]) < .9), 'leafpart'); only(o); shoot(s, cam, o, folder, f'{RAW}/{key}_card{i}', (px, 0, pz), (0, -1, 0), (1.5, 1.5), (512, 512)); bpy.data.objects.remove(o)
        spots = []
        for i in range(230):
            h = rnd.random() ** .85; z = .5 + h * (H - .9); R = .82 * math.sin(min(1, h * 5 + .35) * math.pi / 2) * (1 - h ** 2.4) + .06; a = i * 2.39996; rr = R * (.62 + .38 * rnd.random()); out = Vector((math.cos(a), math.sin(a), 0)); up = (out * .35 + Vector((0, 0, 1))).normalized()
            spots.append(((out.x * rr, out.y * rr, z), .62 * (1 - .35 * h), tuple((out + Vector((0, 0, .35))).normalized()), i % 4, tuple(up)))
        crown = cards(spots, 'leaves', rnd, True); parts = [crown]; bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=.13, depth=2.2, location=(0, 0, 1.0)); w = bpy.context.object; w.name = 'wood'; parts.append(w); info.update(w=2.6, h=H)
    else:
        full = bpy.data.objects[t['full']]; only(full); full.matrix_world = Matrix.Identity(4); me = full.data; n = len(me.vertices); co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); lo, hi = co.min(0), co.max(0); base = co[co[:, 2] < lo[2] + (hi[2] - lo[2]) * .06][:, :2].mean(0)
        rad = float(np.percentile(np.linalg.norm(co[:, :2] - base, axis=1), 99.6)); H = float(hi[2] - lo[2]); cw, ch = t['cell']; half = max(rad, H / 2 * cw / ch) if cw < ch else max(rad, H / 2); size = (half * 2, half * 2 * ch / cw); info.update(w=size[0], h=size[1])
        for i in range(8): a = i / 8 * 2 * math.pi; shoot(s, cam, full, folder, f'{RAW}/{key}_view{i}', (base[0], base[1], lo[2] + size[1] / 2 - .02 * H), (math.sin(a), -math.cos(a), .1), size, (cw, ch))
        shift = Matrix.Translation((-base[0], -base[1], -lo[2]))
        if t.get('mesh'):
            m = bpy.data.objects[t['mesh']]; o = bpy.data.objects.new('m', m.data.copy()); bpy.context.scene.collection.objects.link(o); mc = np.array([v.co[:] for v in o.data.vertices]); b2 = mc[mc[:, 2] < mc[:, 2].min() + .3][:, :2].mean(0); o.data.transform(Matrix.Translation((-b2[0], -b2[1], -mc[:, 2].min()))); info['meshH'] = float(np.ptp(mc[:, 2]))
            leaf = np.array(['twigs' in o.data.materials[p.material_index].name or 'leaves' in o.data.materials[p.material_index].name for p in o.data.polygons]); info['split'] = bool(leaf.any())
            if leaf.any(): a = copy_part(o, leaf, 'leaves'); b = copy_part(o, ~leaf, 'wood'); parts = [a, b]
            else: o2 = copy_part(o, ~leaf, 'wood'); parts = [o2]; reduce(o2, 4200)
            info['leafTex'] = next((x.name for x in o.data.materials if 'twigs' in x.name or 'leaves' in x.name), None); info['woodTex'] = next((x.name for x in o.data.materials if 'twigs' not in x.name and 'leaves' not in x.name and 'dead' not in x.name), None)
        else:
            mats = [m.name for m in me.materials]; mi = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', mi); ar = np.empty(len(mi), np.float32); me.polygons.foreach_get('area', ar); ce = np.empty(len(mi) * 3, np.float32); me.polygons.foreach_get('center', ce); ce = ce.reshape(-1, 3); leaf = np.isin(mi, [i for i, m in enumerate(mats) if 'leaves' in m or m.endswith('twig')]); idx = np.flatnonzero(leaf)
            pick = rnd.choice(idx, min(60000, len(idx)), replace=False, p=ar[idx] / ar[idx].sum()); pts = ce[pick]; c, lab = kmeans(pts, t['cards'], rnd); r = np.array([np.percentile(np.linalg.norm(pts[lab == i] - c[i], axis=1), 88) if (lab == i).sum() > 3 else 0 for i in range(len(c))]); num = np.bincount(lab, minlength=len(c)); good = np.flatnonzero((num > np.median(num) * .8) & (r > np.percentile(r, 35)) & (r < np.percentile(r, 85))); mid = (ce[idx].min(0) + ce[idx].max(0)) / 2; mid[2] -= H * .1
            for i, j in enumerate(rnd.choice(good, 4, replace=False)):
                R = r[j] * 1.12; o = copy_part(full, leaf & (np.linalg.norm(ce - c[j], axis=1) < R * 1.05), 'leafpart'); only(o); d = c[j] - mid
                if t.get('conifer'): out = Vector((d[0], d[1], 0)).normalized(); shoot(s, cam, o, folder, f'{RAW}/{key}_card{i}', tuple(c[j]), (0, 0, 1), (R * 2, R * 2), (512, 512), up=tuple(Vector((0, 0, 1)).cross(out)))
                else: shoot(s, cam, o, folder, f'{RAW}/{key}_card{i}', tuple(c[j]), tuple(d + np.array([0, 0, .01])), (R * 2, R * 2), (512, 512))
                bpy.data.objects.remove(o)
            spots = []
            for i in range(len(c)):
                if r[i] <= 0: continue
                d = c[i] - mid; d2 = d / (np.array([rad, rad, H / 2]) ** 1); nn = Vector(d2).normalized(); nn.z += .25; out = Vector((c[i][0] - base[0], c[i][1] - base[1], -.12 * r[i])); spots.append((tuple(c[i]), float(r[i]) * (1.3 if t.get('conifer') else 1.22), tuple(nn.normalized()), int(rnd.integers(4)), tuple(out)))
            crown = cards(spots, 'leaves', rnd, t.get('conifer')); crown.data.transform(shift); parts = [crown]
            if t.get('wood'):
                w = bpy.data.objects[t['wood'][0]]; o = bpy.data.objects.new('wood', w.data.copy()); bpy.context.scene.collection.objects.link(o); reduce(o, t['wood'][1]); o.data.transform(shift); o.name = 'wood'; parts.append(o); info['woodTex'] = w.data.materials[0].name
    json.dump(info, open(f'{RAW}/{key}.json', 'w')); bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.data.materials.clear(); o.name = f'{key}_{"leaves" if o.name.startswith("leaves") else "wood"}'; o.hide_set(False); o.select_set(True); print('PART', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))
    if key == 'cypress': # pictures of the finished tree: textured with its own cards by foliage.py, so views are shot in a second pass
        pass
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'tree_{key}.glb'), use_selection=True, export_materials='NONE', export_yup=True, export_apply=True, export_tangents=False)
    print('DONE', key, info)

def views(key):
    """Second pass for trees without a scan: pictures of the finished light mesh."""
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, f'tree_{key}.glb')); s, cam = setup(); info = json.load(open(f'{RAW}/{key}.json')); obs = [o for o in bpy.data.objects if o.type == 'MESH']; img = bpy.data.images.load(f'{RAW}/{key}_atlas.png')
    for mode in 'cna':
        for o in obs:
            m = bpy.data.materials.new(o.name + mode); o.data.materials.clear(); o.data.materials.append(m); fake = 'leaves' in o.name; paint(m, os.path.join(PH, 'fir_sapling_medium'), mode); t = m.node_tree; em = next(n for n in t.nodes if n.type == 'EMISSION'); out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
            if fake: i = t.nodes.new('ShaderNodeTexImage'); i.image = img; mix = t.nodes.new('ShaderNodeMixShader'); tr = t.nodes.new('ShaderNodeBsdfTransparent'); t.links.new(i.outputs[1], mix.inputs[0]); t.links.new(tr.outputs[0], mix.inputs[1]); t.links.new(em.outputs[0], mix.inputs[2]); t.links.new(mix.outputs[0], out.inputs[0]); mode == 'c' and t.links.new(i.outputs[0], em.inputs[0])
        s.view_settings.view_transform = 'Standard' if mode == 'c' else 'Raw'; s.render.resolution_x, s.render.resolution_y = 256, 512; cam.data.sensor_fit = 'VERTICAL'; cam.data.ortho_scale = info['h']
        for i in range(8):
            a = i / 8 * 2 * math.pi; z = Vector((math.sin(a), -math.cos(a), .1)).normalized(); x = Vector((0, 0, 1)).cross(z).normalized(); m = Matrix((x, z.cross(x), z)).transposed().to_4x4(); m.translation = Vector((0, 0, info['h'] / 2)) + z * 60; cam.matrix_world = m; s.render.filepath = f'{RAW}/{key}_view{i}_{mode}.png'; bpy.ops.render.render(write_still=True)
    info['w'] = info['h'] / 2; json.dump(info, open(f'{RAW}/{key}.json', 'w'))

a = sys.argv[sys.argv.index('--') + 1:]; views(a[1]) if a[0] == 'views' else main(a[0])
