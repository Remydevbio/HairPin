import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
// `npm run dev:phone` serves over HTTPS on the local network: browsers only offer WebGPU on secure origins.
// Some hosts serve the page from an opaque origin, where crossorigin tags fail to load.
const plainTags = { name: 'plain-tags', enforce: 'post', transformIndexHtml: { order: 'post', handler: (h) => h.replaceAll(' crossorigin', '') } };
// The version in the settings: number from package.json, then day and commit of the build ("+" = with changes that are not committed). Without git only the number.
const git = (...a) => execFileSync('git', a, { cwd: import.meta.dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const version = (dev) => {
  const n = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version; if (dev) return `${n}, development`;
  try { return [n, new Date(git('log', '-1', '--format=%cI')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }), git('describe', '--always', '--abbrev=7', '--dirty=+', '--exclude=*')].join(', '); } catch { return n; }
};
export default defineConfig(({ mode, command }) => ({ base: './', define: { __VERSION__: JSON.stringify(version(command === 'serve')) }, plugins: mode === 'phone' ? [plainTags, basicSsl()] : [plainTags], build: { target: 'esnext', chunkSizeWarningLimit: 2500 }, server: { port: 5277 }, preview: { port: 5278 } }));
