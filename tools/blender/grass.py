"""Side pictures of grass, straw, ferns and weeds for the cards along the road. blender -b -P tools/blender/grass.py"""
import bpy, math, os, sys
import numpy as np
from mathutils import Matrix, Vector
sys.argv = sys.argv[:1] + ['--', 'none']; HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'trees.py')).read().split("\ndef main(key):")[0]; exec(compile(src.replace('os.path.dirname(__file__)', repr(HERE)), 'trees', 'exec'))
KINDS = [('grass_medium_01', '_LOD0', 17, .4, 1.9), ('grass_medium_02', '_geo', 11, .38, 1.55), ('fern_02', 'fern_02_', 3, .22, 1.05), ('shrub_02', '_LOD0', 2, .18, .5)]
rnd = np.random.default_rng(3)
for row, (name, pat, count, spread, scale) in enumerate(KINDS):
    folder = os.path.join(PH, name); bpy.ops.wm.open_mainfile(filepath=os.path.join(folder, name + '.blend')); s, cam = setup(); pool = [o for o in bpy.data.objects if o.type == 'MESH' and pat in o.name and 'node' not in o.name.replace('geonodes', '')]
    for o in list(bpy.data.objects):
        if o.type == 'MESH': o.hide_render = True
    for v in range(4):
        made = []
        for i in range(count):
            p = pool[int(rnd.integers(len(pool)))]; o = bpy.data.objects.new('g', p.data); s.collection.objects.link(o); k = scale * rnd.uniform(.75, 1.15); o.matrix_world = Matrix.Translation((rnd.uniform(-spread, spread), rnd.uniform(-.15, .15), 0)) @ Matrix.Rotation(rnd.uniform(0, 6.28), 4, 'Z') @ Matrix.Rotation(rnd.uniform(-.15, .15), 4, 'X') @ Matrix.Scale(k, 4); made.append(o)
        s.render.resolution_x, s.render.resolution_y = 512, 256; s.render.resolution_percentage = 100; cam.data.sensor_fit = 'HORIZONTAL'; cam.data.ortho_scale = 1.1; cam.matrix_world = Matrix.Translation((0, -20, .255)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
        for mode in 'ca':
            for m in {m for o in made for m in o.data.materials}: paint(m, folder, mode)
            s.view_settings.view_transform = 'Standard' if mode == 'c' else 'Raw'; s.render.filepath = f'{RAW}/grass_{row}_{v}_{mode}.png'; bpy.ops.render.render(write_still=True)
        for o in made: bpy.data.objects.remove(o)
    print('DONE', name, len(pool))
