"""Takes what the Blender scripts left in .cache/toys into the game: pictures to public/assets/tex, anchor points to src/data/rigs.json. Run after rider.py or toys.py: python3 tools/blender/pack.py"""
import json, os; from PIL import Image
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
for k in 'mn': f = os.path.join(R, 'public', 'assets', 'tex', f'rider_{k}.webp'); Image.open(os.path.join(R, '.cache', 'toys', f'rider_{k}.png')).convert('RGB').save(f, quality=90, method=6); print(f, os.path.getsize(f) // 1024, 'kB')
f = os.path.join(R, 'src', 'data', 'rigs.json'); rigs = json.load(open(f))
for t, a in rigs.items():
    j = os.path.join(R, '.cache', 'toys', t + '.json')
    if os.path.exists(j): n = json.load(open(j)); n['wheels'] = {k: v['at'] if isinstance(v, dict) else v for k, v in n['wheels'].items()}; ch = [k for k in n if a.get(k) != n[k]]; a.update(n); ch and print(t, 'changed', ', '.join(ch))
json.dump(rigs, open(f, 'w'), separators=(',', ':'))
