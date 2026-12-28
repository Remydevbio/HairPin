/** Full screen, with the older Safari names. */
const d = document, root = d.documentElement;
export const full = {
  get can() { return !!(d.fullscreenEnabled || d.webkitFullscreenEnabled); },
  get on() { return !!(d.fullscreenElement || d.webkitFullscreenElement); },
  /** Opened from the home screen of a phone: there are no browser bars to hide, so no button is needed. */
  get installed() { return !!navigator.standalone || (!this.on && matchMedia('(display-mode: fullscreen)').matches); },
  own: false,
  /** Has to run inside a click, tap or key press. Gives true when the browser did it. */
  async toggle() {
    this.own = true; try { if (this.on) await (d.exitFullscreen ?? d.webkitExitFullscreen).call(d); else if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' }); else await root.webkitRequestFullscreen(); return true; } catch { return false; } finally { setTimeout(() => { this.own = false; }, 300); }
  },
  why() {
    if (this.can) return 'The browser refused. Press the button with a tap or a mouse click, or press F on the keyboard.';
    if (self !== top) return 'The page around the game does not allow full screen here.';
    return /iPhone|iPod/.test(navigator.userAgent) ? 'iPhone browsers do not offer it to games. Use Share, then Add to Home Screen: opened from there, Hairpin runs without the browser bars.' : 'This browser does not offer it.';
  },
  /** `changed(own)` runs after every switch, also when the player leaves with Escape or the back gesture. */
  watch(changed) { for (const n of ['fullscreenchange', 'webkitfullscreenchange']) d.addEventListener(n, () => changed(this.own)); },
};
