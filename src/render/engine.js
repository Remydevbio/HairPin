import * as THREE from 'three/webgpu';
import { pass, mrt, output, uniform, uv, vec2, vec3, vec4, float, Fn, Loop, mix, smoothstep, length, luminance, fract, sin, dot, screenCoordinate, time, max, min, perspectiveDepthToViewZ, cameraNear, cameraFar, renderOutput } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';

export const isTouch = matchMedia('(pointer: coarse)').matches;

/** Quality levels. `auto` starts from the kind of device and steps down when frames take too long. */
export const QUALITY = {
  low: { ratio: 1, shadow: 0, post: false, samples: 0, blur: 0, ao: false, trees: 0.45, grass: 0.25, particles: 220, reach: 260, tex: 512 },
  medium: { ratio: 1.3, shadow: 1024, post: true, samples: 0, blur: 6, ao: false, trees: 0.75, grass: 0.6, particles: 420, reach: 380, tex: 1024 },
  high: { ratio: 1.75, shadow: 2048, post: true, samples: 4, blur: 9, ao: true, trees: 1, grass: 1, particles: 700, reach: 620, tex: 1024 },
};
/** Materials of things that travel with the camera write 1 here, so the motion blur leaves them sharp. */
export const still = (m) => { m.userData.still = true; return m; };

export class Engine {
  async init(canvas, quality, gl) {
    // a browser that has just started may answer the first question with "no graphics card": ask twice before settling for WebGL 2
    if (!gl && navigator.gpu) { const ask = () => navigator.gpu.requestAdapter({ powerPreference: 'high-performance', featureLevel: 'compatibility' }).catch(() => null); if (!(await ask())) { await new Promise((r) => setTimeout(r, 150)); await ask(); } }
    const r = (this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true, powerPreference: 'high-performance', forceWebGL: gl })); const lost = r.onDeviceLost.bind(r); r.onDeviceLost = (info) => { lost(info); this.onlost?.(this.backend); }; await r.init();
    this.backend = r.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2'; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    this.u = { blur: uniform(1), punch: uniform(0), fade: uniform(1), bloom: uniform(0.3), prev: uniform(new THREE.Matrix4()), inv: uniform(new THREE.Matrix4()), tint: uniform(new THREE.Vector3(1, 1, 1)), lift: uniform(new THREE.Vector3(0, 0, 0)), sat: uniform(1.08), contrast: uniform(1.05), grain: uniform(0.02) };
    this.vp = new THREE.Matrix4(); this.setQuality(quality); new ResizeObserver(() => this.resize()).observe(canvas); addEventListener('resize', () => this.resize()); return this;
  }
  setQuality(name) { this.auto = name === 'auto'; this.level = this.auto ? (isTouch ? 'medium' : 'high') : name; this.q = QUALITY[this.level]; this.slow = 0; this.drop(); this.resize(); this.onquality?.(this.level); }
  resize() {
    const c = this.renderer.domElement, w = (this.w = c.clientWidth || innerWidth), h = (this.h = c.clientHeight || innerHeight), ratio = Math.min(devicePixelRatio, this.q.ratio) * (this.scale ?? 1), key = `${w} ${h} ${ratio}`; if (key === this.size) return; this.size = key;
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false); this.aspect = w / h; if (this.camera) { this.camera.aspect = this.aspect; this.camera.updateProjectionMatrix(); }
  }
  drop() { this.pipe?.dispose?.(); this.pipe = null; }
  use(scene, camera, grade = {}) {
    this.scene = scene; this.camera = camera; camera.aspect = this.aspect; camera.updateProjectionMatrix(); this.cut = true; this.drop(); const { u } = this; this.renderer.toneMappingExposure = grade.exposure ?? 1; u.bloom.value = grade.bloom ?? 0.3; u.sat.value = grade.sat ?? 1.08; u.contrast.value = grade.contrast ?? 1.05; u.tint.value.set(...(grade.tint ?? [1, 1, 1])); u.lift.value.set(...(grade.lift ?? [0, 0, 0])); this.threshold = grade.threshold ?? 1;
  }
  _build() {
    const { u, q, scene, camera } = this, p = pass(scene, camera, { samples: q.samples }); p.setMRT(mrt({ output, still: float(0) }).setBlendMode('still', new THREE.BlendMode(THREE.MaterialBlending))); // blended like the picture, so that smoke in front of a kart can leave the mask alone (`through` in lib.js)
    const tex = p.getTextureNode('output'), mask = p.getTextureNode('still'), depth = p.getTextureNode('depth');
    let base = tex; if (q.ao) { const g = (this.gtao = ao(depth, null, camera)); g.radius.value = 0.9; g.thickness.value = 1.2; g.resolutionScale = 0.5; const a = g.getTextureNode(); this._ao = a; }
    const st = uv(), shade = (c, at) => (q.ao ? c.mul(mix(float(1), this._ao.sample(at).r, float(0.75).mul(smoothstep(0.9995, 0.996, depth.sample(at).r)))) : c);
    const n = q.blur, scenic = Fn(() => { // where was this piece of the world one frame ago? smear along that path
      const z = depth.sample(st).r, ndc = vec4(st.x.mul(2).sub(1), float(1).sub(st.y).mul(2).sub(1), this.renderer.backend.isWebGPUBackend ? z : z.mul(2).sub(1), 1), w = u.inv.mul(ndc), was = u.prev.mul(w.div(w.w)), old = vec2(was.x.div(was.w).mul(0.5).add(0.5), float(0.5).sub(was.y.div(was.w).mul(0.5)));
      const own = mask.sample(st).r, dir = st.sub(old).mul(u.blur).toVar(), len = length(dir); dir.mulAssign(min(float(1), float(0.055).div(max(len, 1e-5)))); const c = st.sub(vec2(0.5, 0.47)); dir.addAssign(c.mul(smoothstep(0.12, 0.7, length(c))).mul(u.punch)); dir.mulAssign(own.oneMinus());
      const j = fract(sin(dot(screenCoordinate.xy, vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5), sum = shade(tex.sample(st).rgb, st).toVar(), weight = float(1).toVar();
      Loop(n, ({ i }) => { const t = float(i).add(j).div(n - 1).sub(0.5), at = st.add(dir.mul(t)), k = mask.sample(at).r.oneMinus(); sum.addAssign(shade(tex.sample(at).rgb, at).mul(k)); weight.addAssign(k); });
      return vec4(sum.div(weight), 1);
    });
    const lit = n ? scenic() : base, glow = bloom(tex, u.bloom, 0.55, this.threshold), col = lit.rgb.add(glow.rgb).toVar(), pipe = new THREE.RenderPipeline(this.renderer), r = length(st.sub(0.5).mul(vec2(1.05, 1)));
    let g = mix(vec3(luminance(col)), col, u.sat).mul(u.tint).add(u.lift); g = max(g, 0).mul(5.5555).pow(u.contrast).div(5.5555); const grain = fract(sin(dot(screenCoordinate.xy.add(fract(time).mul(61)), vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5).mul(u.grain); const v = smoothstep(1.05, 0.32, r).mul(0.34).add(0.66);
    const out = vec4(g.mul(v).mul(u.fade).mul(grain.add(1)), 1); if (q.samples) pipe.outputNode = out; else { pipe.outputColorTransform = false; pipe.outputNode = fxaa(renderOutput(out)); } this.pipe = pipe; // without multisampling, edges are smoothed at the end
  }
  render(dt) {
    const { scene, camera, renderer, u } = this; if (!scene) return; camera.updateMatrixWorld(); this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); u.prev.value.copy(this.cut ? this.vp : this.last); u.inv.value.copy(this.vp).invert(); (this.last ??= new THREE.Matrix4()).copy(this.vp); this.cut = false;
    u.blur.value = dt > 0 ? Math.min(1.6, (this.shutter ?? 0.62) * (1 / 60) / Math.max(dt, 1 / 144)) : 0;
    if (this.q.post) { if (!this.pipe) this._build(); this.pipe.render(); } else renderer.render(scene, camera);
    if (this.auto && dt > 0 && dt < 0.2 && !document.hidden) { this.slow = dt > 1 / 46 ? this.slow + dt : Math.max(0, this.slow - dt * 0.6); if (this.slow > 3 && this.level !== 'low') { const next = this.level === 'high' ? 'medium' : 'low'; this.setQuality(next); this.auto = true; } }
  }
}
export { fxaa, perspectiveDepthToViewZ, cameraNear, cameraFar };

export function dispose(root) { root.traverse((o) => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); for (const m of [].concat(o.material ?? [])) if (!m.userData.shared) m.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
