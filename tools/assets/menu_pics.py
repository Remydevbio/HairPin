"""Stage pictures for the menu. python3 tools/assets/menu_pics.py <folder with <stage>-<second>.png>"""
import sys, glob, os
from PIL import Image
out = os.path.join(os.path.dirname(__file__), '../../public/assets/shots'); os.makedirs(out, exist_ok=True)
for p in sorted(glob.glob(sys.argv[1] + '/*-*.png')):
    im, name = Image.open(p).convert('RGB'), os.path.basename(p).rsplit('-', 1)[0]
    im.save(f'{out}/{name}.webp', quality=78, method=6); im.resize((304, 171), Image.LANCZOS).save(f'{out}/{name}_s.webp', quality=74, method=6)
