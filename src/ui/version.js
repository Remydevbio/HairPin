/** Which copy of the game this is, e.g. "0.2.0, 28 Dec 2026, c9a1002". vite.config.js fills it in. */
export const VERSION = __VERSION__;
performance.setResourceTimingBufferSize?.(3000); // the list of loaded files below stops at 250 otherwise

/**
 * Brings every file this page has loaded up to date in the browser's own store, so that the next start shows the newest game.
 * Hosts let browsers reuse files unasked for a while; 'no-cache' asks again and only downloads what has changed.
 * `step` hears how far it is, from 0 to 1. Rejects when the page itself cannot be reached: a reload would then end on an error page.
 */
export async function renew(step = () => {}) {
  const home = new URL('./', location.href).href, get = async (url, ms) => { const r = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(`${r.status} ${url}`); await r.blob(); };
  await get(home, 10000); const files = new Set(performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.startsWith(home) && n !== home));
  let n = 0; await Promise.allSettled([...files].map((f) => get(f, 60000).finally(() => step(++n / files.size))));
}
