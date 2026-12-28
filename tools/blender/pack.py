"""Rider pictures from .cache/toys to public/assets/tex. Run after rider.py: python3 tools/blender/pack.py"""
import os; from PIL import Image
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
for k in 'mn': f = os.path.join(R, 'public', 'assets', 'tex', f'rider_{k}.webp'); Image.open(os.path.join(R, '.cache', 'toys', f'rider_{k}.png')).convert('RGB').save(f, quality=90, method=6); print(f, os.path.getsize(f) // 1024, 'kB')
