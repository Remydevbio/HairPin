"""Downloads CC0 model sources (.blend) from polyhaven.com into .cache. Run: python3 tools/assets/models.py name ..."""
import os, sys, concurrent.futures as cf
sys.path.insert(0, os.path.dirname(__file__))
from fetch import api, grab, ROOT
CACHE = os.path.join(ROOT, '.cache', 'ph', 'models')
def one(n):
    b = api(n)['blend']['1k']['blend']; d = os.path.join(CACHE, n); grab(b['url'], os.path.join(d, n + '.blend'))
    for rel, v in b.get('include', {}).items(): grab(v['url'], os.path.join(d, rel))
    return n
if __name__ == '__main__':
    with cf.ThreadPoolExecutor(4) as ex:
        for n in ex.map(one, sys.argv[1:]): print(n, flush=True)
