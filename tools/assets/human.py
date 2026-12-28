"""Downloads Blender Studio's human base meshes (CC0) into .cache/human for tools/blender/rider.py. Run: python3 -I tools/assets/human.py"""
import os, urllib.request, zipfile
OUT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '.cache', 'human')); V = 'v1.4.1'; dst = os.path.join(OUT, f'human-base-meshes-{V}.blend'); os.makedirs(OUT, exist_ok=True)
if not os.path.exists(dst):
    z = os.path.join(OUT, 'bundle.zip'); urllib.request.urlretrieve(f'https://download.blender.org/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-{V}.zip', z)
    with zipfile.ZipFile(z) as f, f.open(f'human-base-meshes-bundle-{V}/human_base_meshes_bundle.blend') as a, open(dst, 'wb') as b: b.write(a.read())
    os.remove(z)
print(dst)
