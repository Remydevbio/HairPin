import { THREE, loadTex, texture, vec2, vec3, vec4, float, mix, smoothstep, max, hash21 } from './lib.js';
import { positionWorldDirection, atan, asin, clamp, floor, fract, step, dot, pow, positionWorld, cameraPosition, length, fog, exp, screenCoordinate } from 'three/tsl';
import SKIES from '../data/skies.json';

const lin = (c) => new THREE.Color(c[0], c[1], c[2]);

/** Sky picture, sun, ambient light and haze from one photograph. */
export async function buildSky(engine, scene, look) {
  const s = look.sky, info = SKIES[s.key], tex = await loadTex(s.key, { srgb: true, dir: 'sky', wrap: false, mips: false }); tex.wrapS = THREE.RepeatWrapping;
  const gain = s.gain ?? 1, tint = vec3(...(s.tint ?? [1, 1, 1])), az = ((s.az ?? 40) * Math.PI) / 180, el = ((s.el ?? Math.max(info.el, 9)) * Math.PI) / 180, night = s.night ?? 0;
  const haze = lin(look.haze?.color ?? info.horizon).multiplyScalar((look.haze?.color ? 1 : gain) * (look.haze?.gain ?? 1)); if (!look.haze?.color && s.tint) { haze.r *= s.tint[0]; haze.g *= s.tint[1]; haze.b *= s.tint[2]; } const hz = vec3(haze.r, haze.g, haze.b), ground = vec3(...(s.ground ?? (look.snowy ? [0.55, 0.6, 0.68] : [0.09, 0.085, 0.07]))).mul(gain);
  const seen = (dir, low) => { // dir.y above the horizon reads the picture, below it shows haze or ground
    const u = atan(dir.x, dir.z.negate()).sub(az).div(Math.PI * 2).add(0.5), v = asin(clamp(dir.y, 0.0015, 1)).div(Math.PI / 2), e = texture(tex, vec2(u, v)).level(0).rgb, c = e.div(max(vec3(1.012).sub(e), 0.012)).mul(gain).mul(tint); let sum = c;
    if (night) { const cell = floor(dir.mul(190)), h = hash21(cell.xy.add(cell.z.mul(37.7))), r = length(fract(dir.mul(190)).sub(0.5)), star = step(0.9972, h).mul(smoothstep(0.45, 0.05, r)).mul(fract(h.mul(9137)).mul(1.4).add(0.3)).mul(smoothstep(0.03, 0.3, dir.y)); sum = sum.add(star.mul(night)); if (s.moon) { const m = dir.dot(vec3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))); sum = sum.add(vec3(1, 0.97, 0.88).mul(smoothstep(0.99955, 0.99965, m).mul(5).add(pow(max(m, 0), 900).mul(0.5)).add(pow(max(m, 0), 60).mul(0.05)))); } }
    return mix(sum, low, smoothstep(0.035, -0.02, dir.y));
  };
  scene.backgroundNode = vec4(seen(positionWorldDirection, hz), 1);
  // light from all around, including a bounce from the ground
  const room = new THREE.Scene(), ball = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false })); ball.material.colorNode = clamp(seen(positionWorldDirection, mix(hz, ground, smoothstep(0, -0.25, positionWorldDirection.y))), 0, s.cap ?? 6); room.add(ball);
  const gen = new THREE.PMREMGenerator(engine.renderer), rt = gen.fromScene(room, 0.02, 0.1, 100); scene.environment = rt.texture; scene.environmentIntensity = s.env ?? 1; gen.dispose(); ball.geometry.dispose(); ball.material.dispose();
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)), sun = new THREE.DirectionalLight(lin(s.sun ?? info.sun), s.power ?? 4); sun.color.lerp(new THREE.Color(1, 1, 1), s.sun ? 0 : 0.25); scene.add(sun, sun.target);
  // haze: thicker low down, brighter towards the sun
  const H = look.haze ?? {}, d = positionWorld.sub(cameraPosition), dist = length(d), toSun = pow(max(d.div(max(dist, 0.001)).dot(vec3(dir.x, dir.y, dir.z)), 0), 6), density = float(H.density ?? 0.0011), amount = float(1).sub(exp(dist.mul(density).negate())).mul(H.max ?? 0.96), sunny = vec3(sun.color.r, sun.color.g, sun.color.b).mul((H.glow ?? 0.5) * gain);
  scene.fogNode = fog(hz.add(sunny.mul(toSun)), amount);
  const setShadow = () => { const n = engine.q.shadow; sun.castShadow = n > 0 && (s.power ?? 4) > 0.05; if (!sun.castShadow) return; sun.shadow.mapSize.set(n, n); const c = sun.shadow.camera, w = (sun.userData.w = n > 1024 ? 62 : 46); c.left = c.bottom = -w; c.right = c.top = w; c.near = 1; c.far = 460; c.updateProjectionMatrix(); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; sun.shadow.radius = 2.2; }; setShadow();
  const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(right), t = new THREE.Vector3();
  return { sun, dir, haze, az, info, dispose: () => rt.dispose(), follow(p, ahead) { const w = sun.userData.w ?? 50; t.copy(p).addScaledVector(ahead, w * 0.72); const q = (w * 2) / (engine.q.shadow || 1024), a = Math.round(t.dot(right) / q) * q, b = Math.round(t.dot(up) / q) * q, c = t.dot(dir); t.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(dir, c); sun.target.position.copy(t); sun.position.copy(t).addScaledVector(dir, 230); } };
}
export { dot, screenCoordinate };
