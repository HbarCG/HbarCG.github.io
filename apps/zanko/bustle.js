// AFTERGLOW：港のにぎわい。まわりを行き来する小型艇、点滅する標識灯、ゆっくり振れる探照灯。
// 遊びには関わらない、ながめのための飾り。どの港にも、形から場所を自動で決めて付く。
import * as THREE from './three.module.min.js';
import { Kit, GLOW, MATERIAL, SURF, V, TAU, merge } from './kit.js';
import { SOFT } from './sky.js';

// 小型艇の形。箱ひとつと操縦席、荷のこぶだけ。遠くで小さく見えるもの
let form = null;
function shape() {
  if (form) return form; const k = new Kit();
  k.box(3.4, 2.4, 7, '#a8a294', [0, 0, 0], { nose: [0.6, 0.5], surf: SURF.paint }); k.box(2.2, 1.5, 2.6, '#c8923c', [0, 1.7, 1.2]); k.box(6.6, 0.5, 2, '#5b6470', [0, -0.4, 1.6]); k.box(1.8, 0.7, 1.2, '#26333f', [0, 0.9, -2.7], { surf: SURF.glass });
  k.ball(0.55, '#ff8a5a', [-3.3, -0.3, 1.6], { glow: 2.4, detail: 1 }); k.ball(0.55, '#8ce0ff', [3.3, -0.3, 1.6], { glow: 2.4, detail: 1 }); k.tube(0.9, 0.9, 0.3, '#ffd9a0', [0, 0, 3.6], { glow: 3, sides: 8 }); k.ball(0.4, '#fff2d0', [0, -0.5, -3.6], { glow: 3, detail: 1 });
  form = { solid: merge(k.solid), glow: merge(k.glow) }; return form;
}
const BEAM = new THREE.ConeGeometry(1, 1, 24, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2);   // 先は +Z へ広がる
const light = (color) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { tint: { value: new THREE.Color(color) }, power: { value: 1 } },
  vertexShader: 'varying vec3 n; varying vec3 v; varying float far; void main() { far = position.z; n = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.0); v = normalize(-m.xyz); gl_Position = projectionMatrix * m; }',
  fragmentShader: 'uniform vec3 tint; uniform float power; varying vec3 n; varying vec3 v; varying float far; void main() { float side = abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(tint * power * pow(side, 2.2) * pow(1.0 - far, 1.8), 1.0); }',
});
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), at = V(), next = V(), one = V(1, 1, 1), up = V(0, 1, 0), look = new THREE.Matrix4(), zero = V();

export class Bustle {
  // group は港の置き物、r はその大きさ。color は灯りの色、many は小型艇の数
  constructor(group, r, { color = '#ffd9a0', many = 12, beams = 2 } = {}) {
    this.group = new THREE.Group(); group.add(this.group); this.r = r; this.size = Math.max(0.9, r / 230);
    const { solid, glow } = shape();
    this.body = new THREE.InstancedMesh(solid, MATERIAL.small, many); this.lamp = new THREE.InstancedMesh(glow, GLOW, many); for (const mesh of [this.body, this.lamp]) { mesh.frustumCulled = false; this.group.add(mesh); }
    // 道は2とおり：港のまわりを回る巡回艇と、沖と港を行き来する荷役艇
    this.boats = Array.from({ length: many }, (_, i) => ({ loop: i % 3 !== 2, a: Math.random() * TAU, lift: (Math.random() - 0.5) * 0.9, lean: Math.random() * TAU, far: r * (1.1 + Math.random() * 0.55), pace: (0.035 + Math.random() * 0.04) * (Math.random() < 0.3 ? -1 : 1), phase: Math.random() }));
    // 標識灯：いちばん外へ張りだした所に付ける
    const ends = this.ends(group, r), red = '#ff4a3a';
    this.lights = ends.map((p, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: SOFT, color: new THREE.Color(i % 3 ? color : red).multiplyScalar(3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); s.position.copy(p); this.group.add(s); return { s, beat: i % 3 ? 2.6 : 1.5, shift: i * 0.37 }; });
    // 探照灯：沖へ向けて、ゆっくり首を振る
    this.beams = ends.filter((p) => p.length() > r * 0.5).slice(0, beams).map((p, i) => { const mesh = new THREE.Mesh(BEAM, light(color)); mesh.position.copy(p); mesh.scale.set(r * 0.1, r * 0.1, r * 1.15); mesh.material.uniforms.power.value = 0.2; this.group.add(mesh); return { mesh, out: p.clone().setY(p.y * 0.3).normalize(), i }; });
    this.update(0);
  }
  // 形の頂点から、上下と8方向のはしを探す
  ends(group, r) {
    const ways = [V(0, 1, 0), V(0, -1, 0), ...Array.from({ length: 8 }, (_, i) => V(Math.cos(i * TAU / 8 + 0.2), 0.05, Math.sin(i * TAU / 8 + 0.2)))], best = ways.map(() => ({ d: -1e9, p: V() })), p = V();
    for (const mesh of group.children) { const list = mesh.isMesh && mesh.geometry.attributes.position; if (!list) continue; const step = Math.max(1, Math.floor(list.count / 6000)); for (let i = 0; i < list.count; i += step) { p.fromBufferAttribute(list, i); for (let j = 0; j < ways.length; j += 1) { const d = p.dot(ways[j]); if (d > best[j].d) { best[j].d = d; best[j].p.copy(p); } } } }
    const out = []; for (const { p: e } of best) if (e.length() > 1 && e.length() < r * 4 && !out.some((o) => o.distanceTo(e) < r * 0.16)) out.push(e.clone().addScaledVector(e.clone().normalize(), 3)); return out;
  }
  spot(b, t, out) {
    if (b.loop) { const a = b.a + t * b.pace; return out.set(Math.cos(a) * b.far, Math.sin(a + b.lean) * b.far * b.lift * 0.6, Math.sin(a) * b.far); }
    const u = (((t * Math.abs(b.pace) * 0.5 + b.phase) % 1) + 1) % 1, s = u < 0.5 ? u * 2 : 2 - u * 2, k = s * s * (3 - 2 * s), d = this.r * (1.02 + (1 - k) * 2.1);   // 行って、着いて、また沖へ
    return out.set(Math.cos(b.a + k * 0.35) * d, b.lift * this.r * (0.3 + (1 - k) * 0.5), Math.sin(b.a + k * 0.35) * d);
  }
  update(time) {
    this.boats.forEach((b, i) => { this.spot(b, time, at); this.spot(b, time + 0.4, next); if (next.distanceToSquared(at) > 1e-5) q.setFromRotationMatrix(look.lookAt(zero, next.sub(at), up)); m.compose(at, q, one.setScalar(this.size)); this.body.setMatrixAt(i, m); this.lamp.setMatrixAt(i, m); });
    this.body.instanceMatrix.needsUpdate = this.lamp.instanceMatrix.needsUpdate = true;
    for (const { s, beat, shift } of this.lights) { const k = Math.max(0, 1 - Math.abs(((time + shift) % beat) - 0.16) / 0.16); s.material.opacity = 0.1 + k * 0.9; s.scale.setScalar(this.r * (0.05 + k * 0.05)); }
    for (const { mesh, out, i } of this.beams) { next.copy(out).applyAxisAngle(up, Math.sin(time * 0.17 + i * 2.4) * 0.75).setY(out.y + Math.sin(time * 0.11 + i) * 0.35); mesh.quaternion.setFromUnitVectors(V(0, 0, 1), next.normalize()); }
  }
  drop() { this.body.dispose(); this.lamp.dispose(); this.lights.forEach(({ s }) => s.material.dispose()); this.beams.forEach(({ mesh }) => mesh.material.dispose()); this.group.removeFromParent(); }
}
