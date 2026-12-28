"""Packs the raw Blender pictures from .cache/trees into the files the game loads. Run after the scripts in tools/blender."""
import glob, json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); RAW = os.path.join(ROOT, '.cache', 'trees'); OUT = os.path.join(ROOT, 'public', 'assets', 'tex'); PH = os.path.join(ROOT, '.cache', 'ph', 'models')
def load(p, m='RGBA'): return np.asarray(Image.open(p).convert(m), np.float32)
def bleed(rgb, a): # spread leaf colour into the holes, so small mips do not turn grey
    i = ndimage.distance_transform_edt(a < 100, return_distances=False, return_indices=True); return rgb[tuple(i)]
def save(a, name, q=86): Image.fromarray(a.clip(0, 255).astype('uint8')).save(os.path.join(OUT, name + '.webp'), quality=q, method=6, exact=True); print(name, a.shape, os.path.getsize(os.path.join(OUT, name + '.webp')) // 1024, 'kB')
def cell(path, ao=.62):
    c = load(path + '_c.png'); a = c[..., 3]; s = load(path + '_a.png')[..., 0:1] / 255; return np.dstack([bleed(c[..., :3] * (1 - ao + ao * s), a), a])
def tree(key):
    info = json.load(open(f'{RAW}/{key}.json')); cards = sorted(glob.glob(f'{RAW}/{key}_card?_c.png'))
    if cards: t = [cell(p[:-6], .4) for p in cards]; at = np.vstack([np.hstack(t[:2]), np.hstack(t[2:])]); save(at, f'tree_{key}_l', 84); Image.fromarray(at.clip(0, 255).astype('uint8')).save(f'{RAW}/{key}_atlas.png')
    if os.path.exists(f'{RAW}/{key}_view7_n.png'):
        c = [cell(f'{RAW}/{key}_view{i}') for i in range(8)]
        grid = (lambda v: np.hstack(v)) if c[0].shape[0] > c[0].shape[1] else (lambda v: np.vstack([np.hstack(v[:4]), np.hstack(v[4:])])); save(grid(c), f'tree_{key}_i', 84)
    src = {'fir': 'fir_sapling_medium', 'spruce': 'fir_tree_01', 'oak': 'jacaranda_tree', 'elm': 'tree_small_02', 'olive': 'island_tree_01', 'quiver': 'quiver_tree_02', 'cypress': 'fir_sapling_medium'}.get(key)
    if info.get('leafTex'): d = f'{PH}/{src}/textures/{info["leafTex"]}'; c = load(d + '_diff_1k.png', 'RGB'); a = load(d + '_alpha_1k.png', 'L'); save(np.dstack([bleed(c, a), a]), f'tree_{key}_l', 84)
    if info.get('woodTex'): f = (glob.glob(f'{PH}/{src}/textures/{info["woodTex"]}_diff_1k.*') + glob.glob(f'{PH}/{src}/textures/*[bt]r[au]*_diff_1k.*'))[0]; save(np.asarray(Image.open(f).convert('RGB').resize((512, 512), Image.LANCZOS), np.float32), f'tree_{key}_w', 80)
    return info
def grass():
    rows = []
    for r in range(4): rows.append(np.hstack([cell(f'{RAW}/grass_{r}_{v}', .5) for v in range(4)]))
    save(np.vstack(rows), 'grasscards', 84)
def prop(key, size):
    for k, q in (('c', 82), ('n', 84)): save(np.asarray(Image.open(f'{RAW}/prop_{key}_{k}.png').convert('RGB').resize((size, size), Image.LANCZOS), np.float32), f'prop_{key}_{k}', q)
SIZE = dict(cliffA=1024, cliffB=1024, cliffC=1024, rocks=1024, car=1024)
if __name__ == '__main__':
    for a in sys.argv[1:]:
        if a == 'grass': grass()
        elif a.startswith('prop:'): prop(a[5:], SIZE.get(a[5:], 512))
        else: tree(a)
