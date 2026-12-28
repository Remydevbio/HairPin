// The small pictures in the shop, taken from the game: CHROME=<browser> node tools/dev/wares.mjs [key ...] -> public/assets/shop/<key>.webp   (needs the dev server)
import { mkdirSync, writeFileSync } from 'node:fs';
import { open } from '../../tests/ui/kit.mjs';
import { SHELVES } from '../../src/data/shop.js';
const out = new URL('../../public/assets/shop/', import.meta.url).pathname, only = process.argv.slice(2), g = await open('desktop', { save: { v: 1, stages: {}, set: { quality: 'high' } } }), { p } = g; mkdirSync(out, { recursive: true });
await p.evaluate(() => game.garage('shop')); await p.waitForFunction(() => game.garageView?.toy); let sum = 0;
for (const s of SHELVES) for (const o of [s.own, ...s.goods]) {
  if (only.length && !only.includes(o.key)) continue;
  const url = await p.evaluate(async ({ kind, id, back, wide }) => {
    const v = game.garageView, { engine: e, toy: t } = v; await t.dress({ hat: '', suit: '', [kind]: id }); t.colors(0);
    return new Promise((done) => { // the picture has to be read in the same frame it was drawn in
      let n = 0; v.frame = () => {
        v.stand.rotation.y = back ? 2.6 : 0.62; for (let i = 0; i < 12; i++) t.update(0.016, null); v.stand.updateMatrixWorld(true); const P = v.at.clone(), J = kind === 'hat' ? t.rider.hat : t.rider.bones.chest; J.getWorldPosition(P); P.y += kind === 'hat' ? 0.035 : 0.03; const d = (kind === 'hat' ? 1.42 : 2.42) * (wide ?? 1);
        v.cam.clearViewOffset(); v.cam.position.set(P.x, P.y + d * 0.13, P.z + d); v.cam.lookAt(P); v.sky.follow(v.stand.position, P.clone().set(0, 0, 0)); e.render(0.016); if (++n < 8) return;
        delete v.frame; const src = new Image(); src.src = document.getElementById('view').toDataURL('image/png'); src.decode().then(() => { const c = document.createElement('canvas'), h = src.height; c.width = c.height = 192; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, (src.width - h) / 2, 0, h, h, 0, 0, 192, 192); done(c.toDataURL('image/webp', 0.86)); });
      };
    });
  }, o); const b = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(out + o.key + '.webp', b); sum += b.length;
}
console.log('done', sum >> 10, 'kB', g.errors.slice(0, 3)); await g.close();
