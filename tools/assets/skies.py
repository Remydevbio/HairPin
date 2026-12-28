"""Downloads CC0 skies from polyhaven.com and stores the upper half as a small picture.
Brightness is squeezed with x/(1+x) before the sRGB curve; src/render/sky.js undoes it. The sun sits in the middle of every picture.
Run: python3 tools/assets/skies.py [key ...]   (needs BLENDER=<path to blender> to read .hdr files)"""
import json, os, subprocess, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from fetch import grab, ROOT

OUT = os.path.join(ROOT, 'public', 'assets', 'sky'); CACHE = os.path.join(ROOT, '.cache', 'ph', 'sky'); INFO = os.path.join(ROOT, 'src', 'data', 'skies.json')
SKIES = dict(alpine='kloofendal_48d_partly_cloudy_puresky', cirrus='table_mountain_2_puresky', coast='qwantani_late_afternoon_puresky', clear='syferfontein_18d_clear_puresky',
    evening='evening_road_01_puresky', summit='rustig_koppie_puresky', overcast='snow_field_puresky', veld='mpumalanga_veld_puresky', quarry='quarry_04_puresky', mist='kloofendal_28d_misty_puresky',
    ember='belfast_sunset_puresky', dusk='qwantani_dusk_2_puresky', night='kloppenheim_07_puresky', storm='sunflowers_puresky', finale='wasteland_clouds_puresky',
    dawn='kloppenheim_06_puresky', rose='rosendal_park_sunset_puresky', golden='qwantani_sunset_puresky', moonrise='qwantani_moonrise_puresky', streaks='scythian_tombs_puresky', grey='kloofendal_overcast_puresky')
CONV = "import bpy,sys,numpy as np\na=sys.argv[sys.argv.index('--')+1:]\nfor s,d in zip(a[::2],a[1::2]):\n i=bpy.data.images.load(s); w,h=i.size; p=np.empty(w*h*4,np.float32); i.pixels.foreach_get(p); np.save(d,p.reshape(h,w,4)[...,:3])"

def main(keys):
    os.makedirs(OUT, exist_ok=True); info = json.load(open(INFO)) if os.path.exists(INFO) else {}
    for k in keys:
        n = SKIES[k]; hdr = grab(f'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/{n}_4k.hdr', os.path.join(CACHE, n + '.hdr')); npy = os.path.join(CACHE, k + '.npy')
        subprocess.run([os.environ['BLENDER'], '-b', '--factory-startup', '--python-expr', CONV, '--', hdr, npy], check=True, stdout=subprocess.DEVNULL)
        im = np.load(npy); os.remove(npy); h, w, _ = im.shape           # row 0 is the bottom
        up = im[h // 2:]; lum = up @ np.array([.2126, .7152, .0722], np.float32)
        small = lum.reshape(h // 2 // 16, 16, w // 16, 16).mean((1, 3)); y, x = np.unravel_index(small.argmax(), small.shape)
        ys, xs = np.mgrid[max(0, y * 16 - 24):min(h // 2, y * 16 + 40), x * 16 - 24:x * 16 + 40]; p = lum[ys, xs % w] ** 2; sx = (xs * p).sum() / p.sum(); sy = (ys * p).sum() / p.sum()
        up = np.roll(up, int(w / 2 - sx), 1); el = float(sy / (h / 2) * 90); sun = up[int(sy) - 3:int(sy) + 4, w // 2 - 3:w // 2 + 4].reshape(-1, 3).mean(0)
        expo = .42 / float(np.median(lum[: int(h / 2 * .7)])); up = up * expo
        band = up[int(h * .004):int(h * .02)]; side = lambda a, b: [round(float(v), 4) for v in np.median(band[:, a:b].reshape(-1, 3), 0)]
        info[k] = dict(el=round(el, 2), sun=[round(float(v), 3) for v in sun / sun.max()], horizon=side(0, w), glow=side(w // 2 - 300, w // 2 + 300), zenith=[round(float(v), 4) for v in up[int(h * .4):].reshape(-1, 3).mean(0)])
        e = up / (1 + up); e = np.where(e <= .0031308, e * 12.92, 1.055 * np.clip(e, 1e-6, 1) ** (1 / 2.4) - .055)
        Image.fromarray((e[::-1] * 255 + np.random.rand(*e.shape) - .5).clip(0, 255).astype('uint8')).save(os.path.join(OUT, k + '.webp'), quality=95, method=6)
        print(k, info[k], os.path.getsize(os.path.join(OUT, k + '.webp')) // 1024, 'kB', flush=True); json.dump(info, open(INFO, 'w'), indent=1)

if __name__ == '__main__': main(sys.argv[1:] or list(SKIES))
