// PNG icons from public/icons/icon.svg: CHROME=<browser> node tools/assets/icons.mjs
import { chromium } from 'playwright-core'; import { readFileSync } from 'node:fs';
const dir = new URL('../../public/icons/', import.meta.url).pathname, svg = readFileSync(dir + 'icon.svg', 'utf8'), b = await chromium.launch({ executablePath: process.env.CHROME, headless: true });
for (const n of [180, 512]) { const p = await b.newPage({ viewport: { width: n, height: n } }); await p.setContent(`<style>body{margin:0;background:#17130a}svg{display:block;width:${n}px;height:${n}px}</style>${svg}`); await p.screenshot({ path: `${dir}icon-${n}.png` }); } await b.close();
