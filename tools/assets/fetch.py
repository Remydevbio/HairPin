"""Downloads CC0 material scans from polyhaven.com and packs each into two small files.
<key>_c.webp  colour with a little of the ambient occlusion baked in
<key>_n.webp  red/green: normal x/y (OpenGL), blue: roughness
Run: python3 tools/assets/fetch.py [key ...]"""
import io, json, os, sys, urllib.request, concurrent.futures as cf
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'assets', 'tex'); CACHE = os.path.join(ROOT, '.cache', 'ph', 'tex')
SETS = dict(
    asphalt='asphalt_02', tarmac='asphalt_track', concrete='concrete_floor_worn_001', panel='concrete_wall_007', cobble='cobblestone_pavement',
    planks='weathered_planks', snow='snow_02', snowroad='asphalt_snow', gravel='rocky_trail', redsand='red_sand', brickroad='brick_pavement_02',
    grass='leafy_grass', forest='forrest_ground_01', moor='aerial_grass_rock', leaves='leaves_forest_ground', dry='dry_ground_rocks', ash='burned_ground_01', scree='rocks_ground_02',
    cliff='rock_face_03', crag='aerial_rocks_02', redcliff='cliff_side', basalt='dark_rock', lime='marble_cliff_04',
    stonewall='rock_wall_08', plaster='plastered_wall_02', brick='brick_wall_02', roof='clay_roof_tiles_02', metal='corrugated_iron', paving='concrete_pavement',
)

def grab(url, path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        req = urllib.request.Request(url, headers={'User-Agent': 'asset-fetch'})
        data = urllib.request.urlopen(req, timeout=120).read()
        with open(path, 'wb') as f: f.write(data)
    return path

def api(name):
    return json.load(open(grab(f'https://api.polyhaven.com/files/{name}', os.path.join(CACHE, name + '.json'))))

def pack(key):
    name = SETS[key]; f = api(name); maps = {}
    for want, names in dict(c=['Diffuse', 'diff'], n=['nor_gl'], a=['arm'], r=['Rough', 'rough'], o=['AO', 'ao']).items():
        for k in names:
            if k in f:
                u = f[k]['1k'].get('jpg') or f[k]['1k'].get('png'); maps[want] = Image.open(grab(u['url'], os.path.join(CACHE, os.path.basename(u['url'])))); break
    c = np.asarray(maps['c'].convert('RGB'), np.float32) / 255; n = np.asarray(maps['n'].convert('RGB'), np.float32)
    if 'a' in maps: a = np.asarray(maps['a'].convert('RGB'), np.float32); ao, rough = a[..., 0] / 255, a[..., 1]
    else: ao = np.asarray(maps['o'].convert('L'), np.float32) / 255 if 'o' in maps else np.ones(c.shape[:2]); rough = np.asarray(maps['r'].convert('L'), np.float32)
    c = c * (.45 + .55 * ao[..., None])
    Image.fromarray((c * 255).clip(0, 255).astype('uint8')).save(os.path.join(OUT, key + '_c.webp'), quality=80, method=6)
    Image.fromarray(np.dstack([n[..., 0], n[..., 1], rough]).clip(0, 255).astype('uint8')).save(os.path.join(OUT, key + '_n.webp'), quality=84, method=6)
    lin = (c ** 2.2).reshape(-1, 3).mean(0)
    return key, [round(float(x), 4) for x in lin]

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); keys = sys.argv[1:] or list(SETS)
    with cf.ThreadPoolExecutor(6) as ex:
        for k, m in ex.map(pack, keys): print(k, m, os.path.getsize(os.path.join(OUT, k + '_c.webp')) // 1024, os.path.getsize(os.path.join(OUT, k + '_n.webp')) // 1024, 'kB', flush=True)
