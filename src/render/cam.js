import * as THREE from 'three/webgpu';
import { newFrame } from '../sim/road.js';
import { clamp, smooth, wrapPi } from '../sim/rng.js';
import { TALL } from './poses.js';
const V = () => new THREE.Vector3(), A = V(), B = V(), C = V();
export const VIEWS = [{ name: 'Close', back: 3.5, up: 1.42, look: 0.72, fov: 66 }, { name: 'Far', back: 5.4, up: 2.15, look: 0.8, fov: 62 }, { name: 'Low', back: 2.7, up: 0.78, look: 0.62, fov: 74 }, { name: 'Very close', back: 1.5, up: 1.06, look: 0.26, fov: 68, wide: 9, near: 1 }];
/** Very close, the head of the rider must not hide the road: how much higher it goes for each vehicle, and how much further back for the long ones. */
const NEAR = { trike: [0.2, 0.14], kart: [0.18, 0.04], soapbox: [0.18, 0.2], cart: [0.68, 0.25], chair: [0.5, 0.02], tub: [0.48, 0.1], luge: [-0.08, 0.3], sofa: [0.53, 0.1], donut: [0.11, 0.02], skate: [0.8, 0.18] };

/** Chase camera: follows where the kart is going, not where it points, so slides are seen from the side. Low, wide and nervous at speed. */
export class Cam {
  constructor() { this.cam = new THREE.PerspectiveCamera(70, 1.8, 0.12, 9000); this.dir = V(); this.up = new THREE.Vector3(0, 1, 0); this.shake = 0; this.t = 0; this.first = true; this.mode = 0; this.f = newFrame(); this.fov = 66; this.roll = 0; this.side = 0; this.lift = 0; this.tall = 0; this.down = 0; this.over = 0; }
  kick(a) { this.shake = Math.min(1.4, this.shake + a); }
  update(dt, k, pose, { rough = 0, boost = 0, calm = 1 } = {}) {
    const v = VIEWS[this.mode], [hi, far] = v.near ? NEAR[k.toy.id] ?? [0, 0] : [0, 0], e = (r) => (this.first ? 1 : 1 - Math.exp(-r * dt)), sp = k.speed, fast = clamp(sp / 40, 0, 1.25); this.t += dt; const { road } = k;
    road.at(k.s, this.f); const { T } = this.f, Q = k.q, c = Math.cos(k.chi), s = Math.sin(k.chi); if (k.air || k.fall) A.set(...k.v).setY(k.v[1] * 0.45).normalize(); else A.set(T[0] * c + Q.B[0] * s, T[1] * c + Q.B[1] * s, T[2] * c + Q.B[2] * s);
    road.at(k.s + 7 + sp * 0.34, this.f); B.set(this.f.P[0] + this.f.R[0] * k.d * 0.5 - pose.p.x, (this.f.P[1] - pose.p.y) * 0.8, this.f.P[2] + this.f.R[2] * k.d * 0.5 - pose.p.z).normalize(); A.lerp(B, 0.36).normalize(); // look a little into the bend
    this.dir.lerp(A, e(sp < 3 ? 3 : 8.5)).normalize(); const steep = 0.25 + 0.6 * smooth(0.1, 0.7, Math.abs(k.q.phi)); C.set(0, 1, 0).lerp(pose.up, steep).normalize(); this.up.lerp(C, e(7)).normalize();
    const b = wrapPi(k.beta), swing = clamp(Math.sin(b), -1, 1) * smooth(0.12, 0.7, Math.abs(b)) * (Math.abs(b) < 2.2 ? 1 : 0.2); this.side += (swing * 0.62 - this.side) * e(3.6); this.roll += ((clamp(k.steerV, -1, 1) * 0.022 + swing * 0.055) * calm - this.roll) * e(4.5); this.lift += ((k.air ? Math.min(0.7, k.h * 0.16) : 0) - this.lift) * e(4);
    this.tall += ((TALL[k.toy.id] ?? 0) * (k.stunt ?? 0) - this.tall) * e(5); this.down += ((k.bail > 0.2 ? 1 : 0) - this.down) * e(8); this.over += ((k.air && k.flipTo ? 1 : 0) - this.over) * e(6); // over the head of a rider who stands up; back and down to the one who fell
    const right = C.crossVectors(this.dir, this.up).normalize(), up = B.crossVectors(right, this.dir).normalize(), back = v.back + far + (fast + boost) * (v.near ? 0.2 : 0.35) + this.lift + this.tall * 0.7 + this.down * 2.4 + this.over * (v.near ? 1.5 : 0.6), cam = this.cam; cam.position.copy(pose.p).addScaledVector(this.dir, -back).addScaledVector(up, v.up + hi + this.lift * 0.5 + this.tall + this.down * 0.6).addScaledVector(right, -this.side * 0.95);
    this.shake = Math.max(0, this.shake - dt * 2.8); const j = (this.shake ** 2 * 0.09 + rough * fast * 0.011 + fast ** 3 * 0.0045 + boost * 0.008) * calm; cam.position.addScaledVector(up, (Math.sin(this.t * 83) + Math.sin(this.t * 131 + 2)) * j).addScaledVector(right, Math.sin(this.t * 71 + 1) * j);
    cam.up.copy(up).addScaledVector(right, this.roll * 1.0).normalize(); cam.lookAt(A.copy(pose.p).addScaledVector(this.dir, 6).addScaledVector(up, v.look + hi * 0.55 + 0.15 + this.tall * 0.35 - this.down * 1.5).addScaledVector(right, this.side * 0.9));
    const want = v.fov + (v.wide ?? 21) * smooth(0.12, 1.12, fast) + boost * (v.near ? 5 : 9); this.fov += (want - this.fov) * e(boost ? 7 : 3.2); const wide = cam.aspect > 1.9 ? 1 - Math.min(0.13, (cam.aspect - 1.9) * 0.36) : cam.aspect < 1 ? 1.25 : 1; cam.fov = this.fov * wide; cam.updateProjectionMatrix(); this.first = false;
  }
}
