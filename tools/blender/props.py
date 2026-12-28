"""Scanned props, reduced for the game. blender -b -P tools/blender/props.py -- <key>"""
import bpy, os, sys, math
import numpy as np
from mathutils import Matrix
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); PH = os.path.join(ROOT, '.cache', 'ph', 'models'); RAW = os.path.join(ROOT, '.cache', 'trees'); OUT = os.path.join(ROOT, 'public', 'assets', 'models')
# source, {part: (objects, triangles)}, texture name, picture size
PROPS = dict(
    cliffA=('namaqualand_cliff_01', dict(cliffA=(['namaqualand_cliff_01_LOD3'], 1900)), 'namaqualand_cliff_01'), cliffB=('mountainside', dict(cliffB=(['mountainside_LOD3'], 2400)), 'mountainside'), cliffC=('rock_face_01', dict(cliffC=(['rock_face_01'], 2200)), 'rock_face_01'),
    rocks=('rock_moss_set_01', {f'rock{i}': ([f'rock_moss_set_01_rock0{i}'], 460) for i in range(1, 5)}, 'rock_moss_set_01'), boulder=('boulder_01', dict(boulder=(['boulder_01_LOD3'], 760)), 'boulder_01'),
    jersey=('concrete_road_barrier', dict(jersey=(['concrete_road_barrier_LOD4'], 700)), 'concrete_road_barrier'), car=('covered_car', dict(car=(['covered_car', 'covered_car_wheel_01', 'covered_car_wheel_02', 'covered_car_wheel_03', 'covered_car_wheel_04'], 3400)), 'covered_car'),
    lamp=('street_lamp_01', dict(lamp=(['street_lamp_01'], 1700)), 'street_lamp_01'), hydrant=('fire_hydrant', dict(hydrant=(['fire_hydrant', 'fire_hydrant_cap_01', 'fire_hydrant_cap_02', 'fire_hydrant_cap_03'], 1200)), 'fire_hydrant'), barrel=('Barrel_01', dict(barrel=(['Barrel_01'], 900)), 'Barrel_01_explosive'),
    bin=('metal_trash_can', dict(bin=(['metal_trash_can', 'metal_trash_can_lid', 'metal_trash_can_handle_left', 'metal_trash_can_handle_right'], 1200)), 'metal_trash_can'), aircon=('exterior_aircon_unit', dict(aircon=(['exterior_aircon_unit'], 500)), 'exterior_aircon_unit_01'), cabinet=('utility_box_01', dict(cabinet=(['utility_box_01_box_low'], 600)), 'utility_box_01'),
)
def find(folder, name, what):
    d = os.path.join(folder, 'textures')
    for f in sorted(os.listdir(d)):
        if f.lower().startswith(f'{name}_{what}'.lower()): return os.path.join(d, f)
def px(path, data):
    i = bpy.data.images.load(path); i.colorspace_settings.name = 'Non-Color' if data else i.colorspace_settings.name; w, h = i.size; a = np.empty(w * h * 4, np.float32); i.pixels.foreach_get(a); return a.reshape(h, w, 4)
def save(a, path):
    h, w = a.shape[:2]; b = np.ones((h, w, 4), np.float32); b[..., :3] = a; i = bpy.data.images.new('x', w, h); i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(b.ravel()); i.file_format = 'PNG'; i.filepath_raw = path; i.save()
key = sys.argv[sys.argv.index('--') + 1]; src, parts, t = PROPS[key]; folder = os.path.join(PH, src); bpy.ops.wm.open_mainfile(filepath=os.path.join(folder, src + '.blend')); made = []
for name, (objs, tris) in parts.items():
    bpy.ops.object.select_all(action='DESELECT'); cp = []
    for n in objs:
        o = bpy.data.objects[n]; me = o.data.copy(); c = bpy.data.objects.new(name, me); me.transform(o.matrix_world); bpy.context.scene.collection.objects.link(c); c.select_set(True); cp.append(c)
    bpy.context.view_layer.objects.active = cp[0]
    if len(cp) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > tris: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me; co = np.array([v.co[:] for v in me.vertices]); lo, hi = co.min(0), co.max(0); me.transform(Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])))
    for u in list(me.uv_layers)[1:]: me.uv_layers.remove(u)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.materials.clear(); o.name = name; made.append(o); print('PART', name, n, '->', sum(len(p.vertices) - 2 for p in me.polygons), [round(float(x), 2) for x in hi - lo])
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in made]
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'prop_{key}.glb'), use_selection=True, export_materials='NONE', export_apply=True)
c = px(find(folder, t, 'diff'), False)[..., :3]; r = find(folder, t, 'rough'); a = find(folder, t, 'arm'); nf = find(folder, t, 'nor_gl') or find(folder, t, 'nor'); nn = px(nf, True); rough = px(r, True)[..., 0] if r else px(a, True)[..., 1] if a else np.full(nn.shape[:2], .6)
save(c, f'{RAW}/prop_{key}_c.png'); save(np.dstack([nn[..., 0], nn[..., 1], rough]), f'{RAW}/prop_{key}_n.png'); print('DONE', key)
