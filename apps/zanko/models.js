// AFTERGLOW：船と港の置き物、人工惑星、岩。船の形そのものは ships.js、組み立てる道具は kit.js。
import * as THREE from './three.module.min.js';
import { Kit, MATERIAL, GLOW, SURF, V, TAU, hullMaterial, skinOf, merge, shaded, seeded } from './kit.js';
import { SHIPS as HUMAN_SHIPS } from './ships.js';
import { ALIEN_SHIPS, ALIEN_PORTS } from './forms.js';
import { SPECIAL_SHIPS } from './special.js';
import { WORLD_PORTS } from './ports.js';
import { HULLS } from './catalog.js';
export { seeded };

const BONE = '#d8d1c2', SOOT = '#26272c', STEEL = '#7d838a', RUST = '#a4502c', OCHRE = '#c8923c', NAVY = '#2c3c56', WHITE = '#eceae4';

// 大きな艦ほど、外板の模様を細かく見せる
const SKIN = { cruiser: 'large', tower: 'large', hauler: 'medium', proxy: 'giant', ark: 'giant' };
const cache = new Map();
function partsOf(name) {
  if (!cache.has(name)) {
    const k = new Kit();
    (SHIPS[name] || PLACES[name])(k);
    cache.set(name, k.finish(skinOf(PLACES[name] ? 'giant' : SKIN[name] || (HULLS[name]?.size > 1.6 ? 'medium' : 'small'), HULLS[name]?.maker)));
  }
  return cache.get(name);
}
// 形は使いまわし、置くたびに軽い入れ物だけを作る
export function craftModel(name) {
  const parts = partsOf(name);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(parts.solid, parts.material));
  if (parts.glow) group.add(new THREE.Mesh(parts.glow, GLOW));
  group.userData = { engines: parts.engines, guns: parts.guns, turrets: parts.turrets, radius: parts.solid.boundingSphere.radius };
  return group;
}

// ─────────────────────────────── 港

const SHIPS = { ...HUMAN_SHIPS, ...ALIEN_SHIPS, ...SPECIAL_SHIPS };
const PLACES = {
  ...ALIEN_PORTS, ...WORLD_PORTS,
  harbor(k) {
    k.tube(34, 46, 300, '#77706a', [0, 0, 0], { axis: 'y', sides: 12 });
    for (const [y, r] of [[70, 150], [-40, 190]]) {
      k.ring(r, 13, '#8f7a64', [0, y, 0], { rot: [Math.PI / 2, 0, 0], sides: 60, tube: 8 });
      for (let i = 0; i < 8; i += 1) { const a = (i / 8) * TAU; k.box(r, 8, 11, '#5a5550', [Math.cos(a) * r * 0.5, y, Math.sin(a) * r * 0.5], { rot: [0, -a, 0] }); }
    }
    for (let i = 0; i < 12; i += 1) { const a = (i / 12) * TAU; k.box(18, 12, 46, i % 3 ? '#6b625a' : RUST, [Math.cos(a) * 206, -40, Math.sin(a) * 206], { rot: [0, -a + Math.PI / 2, 0] }); k.ball(2.6, '#ffc36a', [Math.cos(a) * 232, -32, Math.sin(a) * 232], { glow: 1.6 }); }
    k.tube(6, 14, 110, '#4a4643', [0, 200, 0], { axis: 'y', sides: 8 }); k.ball(6, '#ff7a4a', [0, 258, 0], { glow: 1.6 });
    k.box(80, 50, 60, '#84776a', [30, -150, 0]); k.box(50, 34, 90, '#5a5550', [-28, -168, 12]);
    k.greeble(130, [0, -40, 0, 110, 240, 110], 16, ['#77706a', '#5a5550', '#8f7a64', RUST], 101);
  },
  mine(k) {
    k.ball(170, '#5d5348', [0, -70, 0], { detail: 3, squash: [1.25, 0.9, 1] }); k.ball(90, '#4c443b', [150, -20, 60], { detail: 2 }); k.ball(70, '#564c41', [-150, -130, -50], { detail: 2 });
    for (let i = 0; i < 5; i += 1) { const a = i * 1.35; k.box(16, 130 + i * 18, 16, OCHRE, [Math.cos(a) * 90, 120, Math.sin(a) * 80]); k.box(46, 24, 40, '#6a665f', [Math.cos(a) * 90, 190 + i * 9, Math.sin(a) * 80]); k.ball(4, '#ffd070', [Math.cos(a) * 90, 208 + i * 9, Math.sin(a) * 80], { glow: 1.6 }); }
    k.box(120, 30, 90, '#6a665f', [0, 96, 0]); k.box(60, 46, 50, STEEL, [10, 130, 0]);
    k.both((s) => { k.box(10, 10, 210, '#3c3a38', [s * 46, 92, 110]); for (let i = 0; i < 4; i += 1) k.ball(3, '#ffd070', [s * 46, 100, 40 + i * 50], { glow: 1.6 }); });
    k.greeble(110, [0, 110, 0, 170, 40, 150], 18, ['#6a665f', OCHRE, '#4a4643', STEEL], 103);
  },
  garden(k) {
    k.tube(20, 20, 380, '#dcdad0', [0, 0, 0], { axis: 'y', sides: 12 });
    for (const y of [-110, 0, 110]) {
      k.tube(118, 104, 16, '#c6cabf', [0, y - 14, 0], { axis: 'y', sides: 20 });
      for (let i = 0; i < 6; i += 1) { const a = (i / 6) * TAU + y; k.ball(30, '#3f8a5a', [Math.cos(a) * 76, y, Math.sin(a) * 76], { detail: 2, squash: [1, 0.62, 1] }); k.ring(30, 1.6, WHITE, [Math.cos(a) * 76, y, Math.sin(a) * 76], { rot: [Math.PI / 2, 0, 0] }); k.ball(6, '#d6ffb0', [Math.cos(a) * 76, y + 16, Math.sin(a) * 76], { glow: 0.9 }); }
    }
    for (let i = 0; i < 4; i += 1) { const a = (i / 4) * TAU + 0.4; k.box(190, 3, 74, '#31506e', [Math.cos(a) * 190, 175, Math.sin(a) * 190], { rot: [0.3, -a, 0] }); k.box(190, 5, 5, WHITE, [Math.cos(a) * 110, 172, Math.sin(a) * 110], { rot: [0, -a, 0] }); }
    k.ball(6, '#9affc8', [0, 200, 0], { glow: 1.5 }); k.box(60, 36, 130, '#b4b8ac', [0, -60, 120]); k.greeble(50, [0, -60, 110, 60, 50, 120], 12, ['#c6cabf', '#8b9088'], 105);
  },
  spire(k) {
    k.box(70, 560, 70, '#dfe3ea', [0, 60, 0]); k.box(40, 260, 40, '#eef1f5', [0, 450, 0], {}); k.tube(1, 16, 180, '#d2a748', [0, 650, 0], { axis: 'y', sides: 8 }); k.ball(9, '#fff2c8', [0, 742, 0], { glow: 1.8 });
    k.both((s) => { k.box(40, 360, 54, '#c3cad6', [s * 74, 0, 0]); k.box(26, 220, 40, '#aab3c2', [s * 118, -40, 0]); k.box(5, 360, 56, '#d2a748', [s * 52, 0, 0]); k.box(40, 220, 26, '#aab3c2', [0, -40, s * 84]); });
    k.tube(190, 150, 26, '#aab3c2', [0, -120, 0], { axis: 'y', sides: 8 }); k.tube(150, 60, 90, '#8b95a6', [0, -178, 0], { axis: 'y', sides: 8 }); k.ring(220, 5, '#d2a748', [0, -104, 0], { rot: [Math.PI / 2, 0, 0], sides: 80 });
    for (let i = 0; i < 16; i += 1) { const a = (i / 16) * TAU; k.ball(3, '#cfe4ff', [Math.cos(a) * 220, -98, Math.sin(a) * 220], { glow: 1.6 }); }
    k.greeble(60, [0, -104, 0, 260, 10, 260], 14, ['#aab3c2', '#8b95a6', NAVY], 107);
  },
  wrecks(k) {
    const r = seeded(109); const tones = ['#5b4a3d', '#43464c', '#6d4029', '#7a7468', '#3b3335', '#8a6a48'];
    for (let i = 0; i < 26; i += 1) { const a = r() * TAU, d = 30 + r() * 190; const s = 30 + r() * 60; k.box(s, s * (0.5 + r() * 0.6), s * (1.2 + r() * 2.6), tones[Math.floor(r() * 6)], [Math.cos(a) * d, (r() - 0.5) * 190, Math.sin(a) * d], { nose: [0.3 + r() * 0.7, 0.3 + r() * 0.7], rot: [(r() - 0.5) * 0.8, r() * 6, (r() - 0.5) * 0.8] }); }
    for (let i = 0; i < 20; i += 1) { const a = r() * TAU, d = 40 + r() * 170; k.box(6, 6, 90 + r() * 150, '#2c2b2d', [Math.cos(a) * d, (r() - 0.5) * 170, Math.sin(a) * d], { rot: [(r() - 0.5), r() * 6, 0] }); k.ball(3 + r() * 3, r() > 0.5 ? '#ff5a78' : '#ffb35c', [Math.cos(a) * d * 1.1, (r() - 0.5) * 200, Math.sin(a) * d * 1.1], { glow: 1.6 }); }
    k.tube(60, 60, 120, '#43464c', [0, 0, 0], { axis: 'y', sides: 9 }); k.greeble(120, [0, 0, 0, 330, 150, 330], 20, tones, 111);
  },
  listening(k) {
    k.tube(210, 30, 90, '#8b95a6', [0, 0, -70], { sides: 36, open: true }); k.tube(206, 26, 88, '#56606f', [0, 0, -67], { sides: 36, open: true }); k.tube(30, 30, 30, '#56606f', [0, 0, -20]);
    for (let i = 0; i < 3; i += 1) { const a = (i / 3) * TAU; k.box(5, 5, 190, STEEL, [Math.cos(a) * 92, Math.sin(a) * 92, -170], { rot: [Math.sin(a) * 0.85, -Math.cos(a) * 0.85, 0] }); }
    k.ball(14, '#dfe3ea', [0, 0, -245]); k.ball(4, '#ff6a5a', [0, 0, -262], { glow: 1.6 });
    k.box(70, 60, 150, '#7d879a', [0, 0, 70]); k.box(120, 24, 60, '#56606f', [0, -40, 90]); k.box(40, 120, 40, '#aab3c2', [0, 70, 100]); k.ring(212, 5, '#aab3c2', [0, 0, -114], { sides: 60 });
    k.greeble(70, [0, 0, 80, 110, 90, 130], 12, ['#7d879a', '#56606f', STEEL], 113);
  },
  gate(k) {
    k.ring(150, 9, '#565b62', [0, 0, 0], { sides: 6, tube: 6 }); k.ring(138, 3, '#ffdca0', [0, 0, 0], { sides: 6, tube: 5, glow: 1.1 });
    for (let i = 0; i < 6; i += 1) { const a = (i / 6) * TAU; k.box(26, 46, 60, '#7a7468', [Math.cos(a) * 156, Math.sin(a) * 156, 0], { rot: [0, 0, a] }); k.box(8, 48, 18, OCHRE, [Math.cos(a) * 158, Math.sin(a) * 158, -18], { rot: [0, 0, a] }); k.ball(4, '#ffdca0', [Math.cos(a) * 174, Math.sin(a) * 174, 0], { glow: 1.6 }); }
  },
};
export const placeModel = (name) => craftModel(name);

// ─────────────────────────────── 人工惑星「クレイドル」。区画の段に合わせて、外板や灯りが増えていく

export const CRADLE_R = 420;
export class Cradle {
  constructor() {
    this.group = new THREE.Group();
    const R = CRADLE_R;
    // 骨組み：細い鉄骨を、三角に組む。つなぎ目には太い継ぎ手
    const wire = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(R * 0.965, 5), 1).attributes.position, frame = new Kit(), joints = new Set(), mid = V(), a1 = V(), b1 = V(); frame.surf = SURF.bare;
    for (let i = 0; i < wire.count; i += 2) {
      a1.fromBufferAttribute(wire, i); b1.fromBufferAttribute(wire, i + 1); mid.addVectors(a1, b1).multiplyScalar(0.5); const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), b1.clone().sub(a1).normalize())); frame.put(new THREE.CylinderGeometry(1.5, 1.5, a1.distanceTo(b1), 4, 1, true).rotateX(Math.PI / 2), '#6c7480', { at: mid.toArray(), rot: [e.x, e.y, e.z] });
      for (const p of [a1, b1]) { const key = p.toArray().map(Math.round).join(); if (!joints.has(key)) { joints.add(key); frame.put(new THREE.OctahedronGeometry(4), '#8d939b', { at: p.toArray() }); } }
    }
    this.group.add(new THREE.Mesh(merge(frame.solid), MATERIAL.small));   // 鉄骨に窓は付けない
    // 中身：暗い核と、動力炉の光
    const inner = new Kit();
    inner.ball(R * 0.5, '#2c3038', [0, 0, 0], { detail: 3 });
    for (const rot of [[0, 0, 0], [Math.PI / 2, 0, 0], [0, Math.PI / 2, 0]]) inner.ring(R * 0.72, 9, '#454b55', [0, 0, 0], { rot, sides: 60 });
    const r = seeded(7);
    for (let i = 0; i < 40; i += 1) { const d = V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); const q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d)); inner.box(9, 9, R * 0.48, '#383d46', d.clone().multiplyScalar(R * 0.72).toArray(), { rot: [q.x, q.y, q.z] }); }
    this.inner = new THREE.Mesh(shaded(merge(inner.solid)), MATERIAL.giant);
    this.group.add(this.inner);
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(R * 0.52, 4), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { power: { value: 0.3 }, time: { value: 0 } },
      vertexShader: 'varying vec3 n; varying vec3 v; varying vec3 p; void main() { p = position; n = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.0); v = normalize(-m.xyz); gl_Position = projectionMatrix * m; }',
      fragmentShader: 'uniform float power; uniform float time; varying vec3 n; varying vec3 v; varying vec3 p; void main() { float g = abs(sin(p.x * .06)) * abs(sin(p.y * .06 + time)) * abs(sin(p.z * .06)); gl_FragColor = vec4(vec3(1.0, .66, .32) * (pow(max(dot(n, v), 0.0), 1.5) * .5 + g * .8) * power, 1.0); }',
    }));
    this.group.add(this.core);
    // 外板：三角の板を、段が上がるごとに1枚ずつ貼っていく
    const source = new THREE.IcosahedronGeometry(R, 7).attributes.position;
    const tiles = [];
    for (let i = 0; i < source.count; i += 3) {
      const corners = [0, 1, 2].map((j) => V().fromBufferAttribute(source, i + j));
      const mid = corners[0].clone().add(corners[1]).add(corners[2]).divideScalar(3);
      // 南から、かたまりごとに貼られていくように並べる
      const patch = Math.sin(mid.x * 0.011 + 1) + Math.sin(mid.y * 0.013 + 2) + Math.sin(mid.z * 0.012 + 4);
      tiles.push({ corners, mid, order: patch * 0.55 + r() * 0.7 - mid.y / R * 0.5 });
    }
    tiles.sort((a, b) => a.order - b.order);
    const tones = ['#8d939b', '#a0a39f', '#7b838d', '#b0aba0', '#8a8f96'];
    const position = [], normal = [], color = [];
    for (const tile of tiles) {
      const n = tile.mid.clone().normalize();
      const tint = new THREE.Color(tones[Math.floor(r() * tones.length)]).multiplyScalar(0.8 + r() * 0.25);
      const lift = 1 + r() * 0.006;
      const top = tile.corners.map((c) => c.clone().lerp(tile.mid, 0.035).multiplyScalar(lift));
      const low = top.map((c) => c.clone().multiplyScalar(0.972));
      const face = (a, b, c, out) => { for (const p of [a, b, c]) { position.push(p.x, p.y, p.z); normal.push(out.x, out.y, out.z); color.push(tint.r, tint.g, tint.b); } };
      face(top[0], top[1], top[2], n); face(low[0], low[2], low[1], n.clone().negate());
      for (let j = 0; j < 3; j += 1) { const a = top[j], b = top[(j + 1) % 3], c = low[j], d = low[(j + 1) % 3]; const side = b.clone().sub(a).cross(n).normalize(); face(a, c, b, side); face(b, c, d, side); }
    }
    const shell = new THREE.BufferGeometry();
    shell.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    shell.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    shell.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    this.tiles = tiles.length;
    this.shellMaterial = hullMaterial(0.021, 0.05);
    this.shell = new THREE.Mesh(shell, this.shellMaterial);
    this.group.add(this.shell);
    this.extra = new THREE.Group();
    this.group.add(this.extra);
    this.set({});
  }

  // mods は区画ごとの段。pop は住人の数
  set(mods, pop = 0) {
    const key = JSON.stringify(mods) + Math.round(Math.sqrt(pop));
    if (key === this.key) return;
    this.key = key;
    const m = (id) => mods[id] || 0;
    const R = CRADLE_R;
    const total = Object.values(mods).reduce((a, b) => a + b, 0);
    this.shell.geometry.setDrawRange(0, Math.floor(this.tiles * Math.min(1, 0.2 + total / 30)) * 24);
    this.shellMaterial.userData.lit.value = Math.min(0.5, 0.01 + Math.sqrt(pop) * 0.0042);
    this.core.material.uniforms.power.value = 0.35 + m('reactor') * 0.22;
    this.extra.children.forEach((mesh) => mesh.geometry.dispose());
    this.extra.clear();
    const k = new Kit();
    // 入港口（いつでもある）
    k.tube(62, 74, 60, '#6c7480', [0, 0, R], { sides: 8, open: true }); k.tube(60, 60, 8, '#14161b', [0, 0, R + 4], { sides: 8 }); k.ring(66, 4, '#ffcf70', [0, 0, R + 32], { sides: 8, glow: 1.3 });
    const spot = (lat, lon, r = R) => [Math.cos(lat) * Math.sin(lon) * r, Math.sin(lat) * r, Math.cos(lat) * Math.cos(lon) * r];
    const upright = (lat, lon) => { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(...spot(lat, lon, 1)))); return [e.x, e.y, e.z]; };
    // 農園：緑に光る丸屋根が、赤道のまわりに並ぶ
    for (let i = 0; i < m('farm') * 4; i += 1) { const lon = 0.5 + (i % 10) * 0.55, lat = -0.18 - Math.floor(i / 10) * 0.3; k.ball(38, '#2f6b45', spot(lat, lon), { detail: 2 }); k.ring(40, 4, '#c6cabf', spot(lat, lon, R + 8), { rot: upright(lat, lon).map((v, j) => v + (j === 0 ? Math.PI / 2 : 0)) }); k.ball(9, '#c8ffa8', spot(lat, lon, R + 32), { glow: 1 }); }
    // 居住区：塔の街
    const r = seeded(13);
    for (let i = 0; i < m('housing') * 16; i += 1) { const lat = 0.35 + r() * 0.5, lon = -0.9 + r() * 1.5; const h = 26 + r() * 60; k.box(13 + r() * 10, h, 13 + r() * 10, r() > 0.3 ? '#a8a294' : '#8b8f96', spot(lat, lon, R + h / 2 - 4), { rot: upright(lat, lon) }); if (i % 3 === 0) k.ball(2.4, '#ffcf8a', spot(lat, lon, R + h + 2), { glow: 1.6 }); }
    // 交易港：桟橋が伸びる
    for (let i = 0; i < m('port') * 2; i += 1) { const lon = (i % 2 ? -1 : 1) * (0.26 + Math.floor(i / 2) * 0.13); k.box(13, 11, 190, '#6c7480', spot(0.02, lon, R + 90), { rot: [0, lon, 0] }); k.box(50, 15, 24, '#a4502c', spot(0.02, lon, R + 160), { rot: [0, lon, 0] }); k.ball(4, '#ffcf70', spot(0.02, lon, R + 190), { glow: 1.6 }); }
    // 造船台：弓なりの組立枠
    if (m('yard')) { const arc = 0.5 + m('yard') * 0.95; k.ring(R + 130, 10, '#7a7468', [0, 0, 0], { rot: [Math.PI / 2 + 0.25, 0, 2.2], arc, sides: 60 }); k.ring(R + 165, 7, '#56606f', [0, 0, 0], { rot: [Math.PI / 2 + 0.25, 0, 2.2], arc, sides: 60 }); for (let i = 0; i <= m('yard') * 4; i += 1) { const a = 2.2 + (i / (m('yard') * 4)) * arc; const at = V(Math.cos(a) * (R + 147), Math.sin(a) * (R + 147), 0).applyEuler(new THREE.Euler(Math.PI / 2 + 0.25, 0, 0)); k.ball(6, '#ffb35c', at.toArray(), { glow: 1.4 }); } }
    // 工廠：煙突と炉の火
    for (let i = 0; i < m('works') * 3; i += 1) { const lat = -0.6 - (i % 3) * 0.13, lon = 0.2 + Math.floor(i / 3) * 0.22; k.tube(9, 13, 70, '#5b4a3d', spot(lat, lon, R + 28), { axis: 'y', rot: upright(lat, lon), sides: 8 }); k.ball(8, '#ff7a3c', spot(lat, lon, R + 64), { glow: 1.5 }); }
    // 砲台
    for (let i = 0; i < m('guns') * 3; i += 1) { const lon = (i / (m('guns') * 3)) * TAU, lat = i % 2 ? 0.95 : -0.95; k.tube(20, 27, 26, '#56606f', spot(lat, lon, R + 10), { axis: 'y', rot: upright(lat, lon), sides: 8 }); k.tube(4, 5, 74, '#2c2e34', spot(lat, lon, R + 52), { axis: 'y', rot: upright(lat, lon), sides: 6 }); }
    // 研究所：空を向いた皿
    for (let i = 0; i < m('lab'); i += 1) { const lat = 1.15, lon = 1.6 + i * 0.9; k.tube(38, 6, 22, '#dfe3ea', spot(lat, lon, R + 52), { axis: 'y', rot: upright(lat, lon), sides: 18 }); k.tube(5, 8, 46, '#6c7480', spot(lat, lon, R + 20), { axis: 'y', rot: upright(lat, lon), sides: 6 }); k.ball(4, '#8ce0ff', spot(lat, lon, R + 76), { glow: 1.6 }); }
    this.extra.add(new THREE.Mesh(shaded(merge(k.solid)), MATERIAL.giant), new THREE.Mesh(merge(k.glow), GLOW));
  }
  update(time) { this.core.material.uniforms.time.value = time * 0.4; }
}

// ─────────────────────────────── 岩

export function rockGeometry(seed, detail = 7) {
  const r = seeded(seed);
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const a = [r() * 9, r() * 9, r() * 9], stretch = [0.8 + r() * 0.5, 0.65 + r() * 0.4, 0.8 + r() * 0.5];
  // ところどころに、ぶつかった跡のくぼみをつける
  const pits = Array.from({ length: 9 }, () => ({ at: V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), size: 0.25 + r() * 0.45 }));
  const v = V();
  const place = (x, y, z) => {
    v.set(x, y, z).normalize();
    let bump = Math.sin(v.x * 3.1 + a[0]) * Math.sin(v.y * 3.7 + a[1]) * Math.sin(v.z * 3.3 + a[2]) * 0.3 + Math.sin(v.x * 8 + a[1]) * Math.sin(v.y * 7 + a[2]) * Math.sin(v.z * 9 + a[0]) * 0.09;
    for (const pit of pits) { const e = v.distanceTo(pit.at) / pit.size; if (e < 1.4) bump += (e < 1 ? (e * e - 1) * 0.5 : (1.4 - e) * 0.16) * pit.size * 0.6; }
    v.multiplyScalar(1 + bump); v.set(v.x * stretch[0], v.y * stretch[1], v.z * stretch[2]); return v.clone();
  };
  const normal = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 1) {
    const n = V().fromBufferAttribute(p, i).normalize(), u = V(0, 1, 0.3).cross(n).normalize().multiplyScalar(0.03), w = n.clone().cross(u);
    const at = place(n.x, n.y, n.z), d1 = place(n.x + u.x, n.y + u.y, n.z + u.z).sub(at), d2 = place(n.x + w.x, n.y + w.y, n.z + w.z).sub(at);
    p.setXYZ(i, at.x, at.y, at.z); d1.cross(d2).normalize().toArray(normal, i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
  g.deleteAttribute('uv');
  return g;
}
// 岩肌。細かいざらつきは、形ではなく光の計算で出す
export const ROCK_MATERIAL = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0.04 });
ROCK_MATERIAL.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vAt; float h31(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
    float n31(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); } float grain = 0.5;`)
    .replace('#include <color_fragment>', '#include <color_fragment>\ngrain = n31(vAt * 5.0) * 0.5 + n31(vAt * 13.0) * 0.32 + n31(vAt * 31.0) * 0.18; diffuseColor.rgb *= 0.45 + grain * 1.1;')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 at = -vViewPosition, sx = dFdx(at), sy = dFdy(at), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); vec2 dg = clamp(vec2(dFdx(grain), dFdy(grain)), -0.12, 0.12);
        float unit = length(sx) / max(length(dFdx(vAt)), 1e-6); normal = normalize(abs(det) * normal - sign(det) * (dg.x * r1 + dg.y * r2) * 0.13 * unit); }`);
};
