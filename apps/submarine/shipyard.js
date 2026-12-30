// 無音潜航：水上艦・基地・機雷・ミサイルの3Dの形。寸法は data.js の SHIPS から組み立てる。
// 艦首が -Z、上が +Y、水線が y = 0。1 = 1メートル。
import * as THREE from './three.module.min.js';
import { SHIPS } from './data.js';
import { propeller } from './models.js';

const HALF = Math.PI / 2;

// 船体：断面の輪を艦首から艦尾へつなぐ。上は開いた甲板、下は船底
function hull(spec, { flare = 0.25, sheer = 0.5, high, stern = 0.8, wide = 1 }) {
  const { length: L, beam: B, draft: D } = spec;
  const long = 48;
  const round = 15;
  const position = [];
  const color = [];
  const index = [];
  const grey = new THREE.Color(spec.paint);
  const red = new THREE.Color('#6d2119');
  const black = new THREE.Color('#12171a');
  for (let i = 0; i <= long; i += 1) {
    const t = i / long;
    // 水線の幅：艦首でとがり、中央で広く、艦尾で少ししぼむ
    const waist = Math.min(1, (t / 0.36) ** 0.75) * (t > 0.72 ? 1 - ((t - 0.72) / 0.28) ** 2 * (1 - stern) : 1);
    const deck = Math.min(1, (t / 0.24) ** 0.62) * (t > 0.8 ? 1 - ((t - 0.8) / 0.2) ** 2 * (1 - stern) * 0.6 : 1);
    const top = high * (1 + sheer * Math.max(0, 1 - t / 0.42) ** 1.6);
    const keel = D * (t < 0.06 ? 0.35 + t * 10.8 : t > 0.82 ? 1 - ((t - 0.82) / 0.18) * 0.72 : 1);
    const rake = Math.max(0, 1 - t / 0.09);          // 艦首の傾き
    for (let j = 0; j <= round; j += 1) {
      const s = j / round;                            // 0 が左の甲板、1 が右の甲板
      const side = s < 0.5 ? -1 : 1;
      const k = Math.abs(s - 0.5) * 2;                // 1 が甲板、0 が竜骨
      const above = Math.max(0, (k - 0.45) / 0.55);
      const x = k > 0.45 ? THREE.MathUtils.lerp(waist, deck * wide, above ** (1 + flare)) : waist * Math.min(1, (k / 0.45) ** 0.42);
      const y = k > 0.45 ? above * top : -keel * (1 - (k / 0.45) ** 3);
      position.push(side * x * B / 2, y, (t - 0.5) * L - rake * (y / high) * L * 0.028);
      const c = y > 0.9 ? grey : y > -0.5 ? black : red;
      color.push(c.r, c.g, c.b);
    }
  }
  const n = round + 1;
  for (let i = 0; i < long; i += 1) for (let j = 0; j < round; j += 1) { const a = i * n + j; index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  // 甲板と、艦尾の板
  const base = position.length / 3;
  for (let i = 0; i <= long; i += 1) for (const j of [0, round]) { const k = (i * n + j) * 3; position.push(position[k], position[k + 1] - 0.05, position[k + 2]); const c = new THREE.Color(spec.deck); color.push(c.r, c.g, c.b); }
  for (let i = 0; i < long; i += 1) { const a = base + i * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const last = position.length / 3;
  for (let j = 0; j <= round; j += 1) { const k = (long * n + j) * 3; position.push(position[k], position[k + 1], position[k + 2]); color.push(grey.r * 0.8, grey.g * 0.8, grey.b * 0.8); }
  for (let j = 1; j < round; j += 1) index.push(last, last + j, last + j + 1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const LOOK = {
  cargo: { paint: '#23394a', deck: '#7a4232' },
  frigate: { paint: '#7d8b93', deck: '#4d585c' },
  destroyer: { paint: '#74828b', deck: '#475256' },
  battleship: { paint: '#66747d', deck: '#8b7350' },
  carrier: { paint: '#6d7b84', deck: '#3b4448' },
};

// tune(material) は、水中の光や、遠くのかすみを足すために描く側から渡される
export function makeShip(type, tune = (m) => m) {
  const spec = { ...SHIPS[type], ...LOOK[type] };
  const { length: L, beam: B } = spec;
  const g = new THREE.Group();
  const paints = new Map();
  const mat = (color, metalness = 0.25, roughness = 0.65) => { const key = `${color}${metalness}`; if (!paints.has(key)) paints.set(key, tune(new THREE.MeshStandardMaterial({ color, metalness, roughness }))); return paints.get(key); };
  const grey = mat(spec.paint); const pale = mat('#a9b6bc'); const dark = mat('#20282c'); const glass = mat('#0b1418', 0.7);
  const add = (geometry, material, x, y, z, rx = 0, ry = 0, rz = 0, parent = g) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  // 少しすぼまった箱（上部構造物）。y は底の高さ、z は艦首側が負
  const block = (w, h, d, x, y, z, m = grey, taper = 0.88) => { const b = new THREE.CylinderGeometry(Math.SQRT1_2 * taper, Math.SQRT1_2, 1, 4, 1); b.rotateY(Math.PI / 4); b.scale(w, h, d); const mesh = add(b.toNonIndexed(), m, x, y + h / 2, z); mesh.geometry.computeVertexNormals(); return mesh; };
  const tube = (r, h, m, x, y, z, r2 = r, rx = 0) => add(new THREE.CylinderGeometry(r2, r, h, 16), m, x, y + h / 2, z, rx);
  const windows = (w, x, y, z) => add(new THREE.BoxGeometry(w, 0.9, 0.3), glass, x, y, z);
  const shell = tune(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.62, side: THREE.DoubleSide }));
  const body = (shape) => add(hull(spec, shape), shell, 0, 0, 0);
  // 砲塔。r は旋回盤の半径、guns は砲身の数
  const turret = (r, y, z, back, guns, long) => {
    const t = new THREE.Group();
    t.position.set(0, y, z);
    t.rotation.y = back ? Math.PI : 0;
    g.add(t);
    add(new THREE.CylinderGeometry(r * 0.8, r * 0.8, r * 0.7, 24), grey, 0, 0, 0, 0, 0, 0, t);
    const top = new THREE.CylinderGeometry(Math.SQRT1_2 * 0.8, Math.SQRT1_2, 1, 4, 1); top.rotateY(Math.PI / 4); top.scale(r * 1.75, r * 0.62, r * 2.1);
    add(top, grey, 0, r * 0.62, r * 0.15, 0, 0, 0, t);
    for (let i = 0; i < guns; i += 1) add(new THREE.CylinderGeometry(long * 0.018, long * 0.027, long, 12), grey, (i - (guns - 1) / 2) * r * 0.5, r * 0.72 + long * 0.05, -r * 0.8 - long / 2, -HALF + 0.1, 0, 0, t);
    return t;
  };
  const radar = (x, y, z, w) => { const r = new THREE.Group(); r.position.set(x, y, z); add(new THREE.BoxGeometry(w, w * 0.42, 0.25), dark, 0, 0, 0, 0.12, 0, 0, r); add(new THREE.CylinderGeometry(0.2, 0.2, 1.4, 8), dark, 0, -0.7, 0, 0, 0, 0, r); g.add(r); (g.userData.radars ||= []).push(r); };
  const mast = (x, y, z, h) => { for (const [a, b] of [[-1, 0.6], [1, 0.6], [0, -1]]) { const leg = tube(0.24, h, grey, x + a * h * 0.07, y, z + b * h * 0.07, 0.14); leg.rotation.set(-b * 0.07, 0, a * 0.07); } for (const k of [0.45, 0.7, 0.92]) add(new THREE.BoxGeometry(h * (0.55 - k * 0.3), 0.28, 0.28), grey, x, y + h * k, z); };
  const funnel = (w, h, d, y, z) => { block(w, h, d, 0, y, z, grey, 0.8); block(w * 0.82, h * 0.14, d * 0.82, 0, y + h * 0.95, z, dark, 0.95); (g.userData.smoke ||= []).push([0, y + h, z]); };

  if (type === 'cargo') {
    const high = 8;
    body({ high, flare: 0.3, sheer: 0.55, stern: 0.86 });
    for (let i = 0; i < 5; i += 1) {
      const z = -L * 0.34 + i * L * 0.135;
      for (let x = -3; x <= 3; x += 1) for (let y = 0; y < 2 + ((i * 3 + x * x) % 3); y += 1) add(new THREE.BoxGeometry(2.9, 2.6, L * 0.115), mat(['#a33d2c', '#c08a35', '#3d6e86', '#5f6f63', '#8c9599', '#7c3f5b'][(i * 5 + x * 7 + y * 3 + 60) % 6], 0.1, 0.8), x * 3.1, high + 1.4 + y * 2.65, z);
    }
    block(B * 0.86, 15, 13, 0, high, L * 0.36, mat('#d8dcd6'), 0.98); block(B * 1.02, 3, 9, 0, high + 15, L * 0.355, mat('#d8dcd6'), 0.96); windows(B * 0.96, 0, high + 16.8, L * 0.355 - 4.6);
    for (let i = 0; i < 4; i += 1) windows(B * 0.7, 0, high + 3 + i * 3, L * 0.36 - 6.5);
    funnel(6, 11, 6, high + 8, L * 0.44); mast(0, high + 18, L * 0.36, 9); tube(0.4, 13, mat('#c08a35'), 0, high, -L * 0.42);
  }
  if (type === 'frigate' || type === 'destroyer') {
    const big = type === 'destroyer';
    const high = big ? 7 : 5.6;
    const k = L / 163;
    body({ high, flare: 0.55, sheer: 0.45, stern: 0.88 });
    turret(3.1 * k + 0.5, high + 1.2, -L * 0.335, false, 1, 8.5);
    for (let i = 0; i < (big ? 32 : 8); i += 1) add(new THREE.BoxGeometry(0.95, 0.2, 0.95), dark, (i % (big ? 8 : 4) - (big ? 3.5 : 1.5)) * 1.15, high + 1.1 + (big ? 0 : 0), -L * 0.265 + Math.floor(i / (big ? 8 : 4)) * 1.2);
    block(B * 0.86, 6.5 * k + 1, L * 0.17, 0, high, -L * 0.13, grey, 0.93); block(B * 0.74, 5 * k + 1, L * 0.105, 0, high + 6.5 * k + 1, -L * 0.135, grey, 0.86);
    windows(B * 0.62, 0, high + 10.2 * k + 1.5, -L * 0.135 - L * 0.05);
    if (big) for (const side of [-1, 1]) add(new THREE.CylinderGeometry(2.1, 2.1, 0.4, 8), pale, side * B * 0.325, high + 8.8, -L * 0.135, 0, Math.PI / 8, side * HALF);   // 固定式のレーダーの板
    mast(0, high + 11.5 * k + 2, -L * 0.1, 17 * k + 3); radar(0, high + 12 * k + 12, -L * 0.1, 5);
    funnel(B * 0.42, 8 * k + 1, L * 0.055, high + 3, 0); if (big) funnel(B * 0.42, 8, L * 0.055, high + 3, L * 0.13);
    block(B * 0.7, 4.5, L * 0.16, 0, high, L * 0.06, grey, 0.95);
    for (const side of [-1, 1]) { const rack = new THREE.Group(); rack.position.set(side * B * 0.3, high + 1.6, L * 0.045); rack.rotation.set(0, side * 0.7, 0); for (let i = 0; i < 3; i += 1) add(new THREE.CylinderGeometry(0.32, 0.32, 5, 10), pale, (i - 1) * 0.75, i === 1 ? 0.6 : 0, 0, HALF, 0, 0, rack); g.add(rack); }
    block(B * 0.86, 6, L * 0.12, 0, high, L * 0.225, grey, 0.96); radar(0, high + 9, L * 0.2, 3.4);
    add(new THREE.CylinderGeometry(B * 0.33, B * 0.33, 0.06, 32), pale, 0, high + 0.12, L * 0.385); add(new THREE.CylinderGeometry(B * 0.29, B * 0.29, 0.08, 32), dark, 0, high + 0.13, L * 0.385);
    add(new THREE.SphereGeometry(B * 0.16, 16, 10), dark, 0, -spec.draft - 0.3, -L * 0.42).scale.z = 2;   // 艦首の下のソナー
  }
  if (type === 'battleship') {
    const high = 9.5;
    body({ high, flare: 0.35, sheer: 0.55, stern: 0.72 });
    turret(8.2, high + 1.6, -L * 0.265, false, 3, 21); turret(8.2, high + 6.8, -L * 0.175, false, 3, 21); turret(8.2, high + 1.6, L * 0.225, true, 3, 21);
    tube(6.6, 5.4, grey, 0, high, -L * 0.175);
    block(B * 0.62, 7, L * 0.31, 0, high, L * 0.01, grey, 0.94); block(B * 0.42, 6, L * 0.22, 0, high + 7, 0, grey, 0.92);
    block(8.5, 16, 9, 0, high + 9, -L * 0.075, grey, 0.72); block(10.5, 3.2, 8, 0, high + 13, -L * 0.082, grey, 0.96); windows(9.6, 0, high + 15, -L * 0.082 - 4.1);
    tube(1.9, 5, grey, 0, high + 25, -L * 0.075, 1.6); add(new THREE.BoxGeometry(14, 1.5, 2.2), grey, 0, high + 30.6, -L * 0.075); mast(0, high + 31, -L * 0.075, 13); radar(0, high + 38, -L * 0.075, 6);
    funnel(8.5, 14, 11, high + 9, -L * 0.012); funnel(8.5, 14, 11, high + 9, L * 0.075); mast(0, high + 17, L * 0.04, 18);
    block(8, 9, 8, 0, high + 7, L * 0.13, grey, 0.8); add(new THREE.BoxGeometry(11, 1.4, 1.8), grey, 0, high + 17, L * 0.13);
    for (const side of [-1, 1]) for (let i = 0; i < 5; i += 1) { const t = turret(2.7, high + (i % 2 ? 3.5 : 0.8), -L * 0.07 + i * 13, false, 2, 6.5); t.position.x = side * (B * 0.36 - (i % 2 ? 1.5 : 0)); t.rotation.y = -side * HALF; }
    for (const side of [-1, 1]) for (let i = 0; i < 8; i += 1) { tube(0.28, 1.4, dark, side * B * 0.24, high + 13, -L * 0.03 + i * 6, 0.28).rotation.set(-0.5, 0, side * 0.9); }
  }
  if (type === 'carrier') {
    const high = 15.5;
    body({ high, flare: 0.9, sheer: 0.05, stern: 0.9, wide: 1.28 });
    // 飛行甲板と、斜めの甲板
    const plate = new THREE.Shape([[-B * 0.42, -L * 0.5], [B * 0.42, -L * 0.5], [B * 0.62, -L * 0.36], [B * 0.86, -L * 0.1], [B * 0.92, L * 0.2], [B * 0.62, L * 0.32], [B * 0.55, L * 0.49], [-B * 0.55, L * 0.49], [-B * 0.98, L * 0.2], [-B * 1.02, -L * 0.13], [-B * 0.72, -L * 0.27], [-B * 0.5, -L * 0.36]].map(([x, z]) => new THREE.Vector2(x, z)));
    const flat = new THREE.ExtrudeGeometry(plate, { depth: 1.6, bevelEnabled: false }); flat.rotateX(HALF);
    add(flat, mat('#3b4448', 0.1, 0.9), 0, high + 3.4, 0);
    const line = mat('#e7ecea', 0, 0.8); const top = high + 3.45;
    for (let i = 0; i < 12; i += 1) add(new THREE.BoxGeometry(0.7, 0.08, 9), line, B * 0.12 - i * 1.55 + 4, top, L * 0.42 - i * L * 0.052 - 6, 0, 0.1, 0);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.5, 0.08, L * 0.62), line, -B * 0.18 + s * 11, top, L * 0.09, 0, 0.1, 0);
    const x = B * 0.72;
    block(8.5, 11, 30, x, high + 3, L * 0.09, grey, 0.95); block(9.5, 4, 17, x, high + 14, L * 0.08, grey, 0.92); windows(8, x, high + 16.6, L * 0.08 - 8.3); mast(x, high + 18, L * 0.09, 19); radar(x, high + 27, L * 0.09, 7); (g.userData.smoke ||= []).push([x, high + 19, L * 0.12]);
    // 並んだ艦上機
    const jet = (px, pz, turn) => { const p = new THREE.Group(); const m = mat('#9aa7ad', 0.3); add(new THREE.CylinderGeometry(0.9, 0.55, 15, 10), m, 0, 0, 0, HALF, 0, 0, p); add(new THREE.ConeGeometry(0.9, 3, 10), m, 0, 0, -9, -HALF, 0, 0, p); const wing = new THREE.Shape([[0, -2], [6, 3], [6, 4.5], [0, 4.5], [-6, 4.5], [-6, 3]].map(([a, b]) => new THREE.Vector2(a, b))); const w = new THREE.ExtrudeGeometry(wing, { depth: 0.25, bevelEnabled: false }); w.rotateX(HALF); add(w, m, 0, 0, 0, 0, 0, 0, p); for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.2, 3, 2.6), m, s * 1.3, 1.6, 6, -0.3, 0, s * -0.25, p); add(new THREE.SphereGeometry(0.7, 10, 8), glass, 0, 0.8, -5, 0, 0, 0, p).scale.z = 2.2; p.position.set(px, high + 5.4, pz); p.rotation.y = turn; g.add(p); };
    for (let i = 0; i < 6; i += 1) jet(B * 0.72, -L * 0.13 - i * 11.5, -HALF - 0.5); for (let i = 0; i < 5; i += 1) jet(B * 0.42 - i * 0.6, L * 0.27 + i * 12, -HALF + 0.5); jet(B * 0.1, -L * 0.37, 0); jet(-B * 0.24, -L * 0.31, 0.03);
  }
  // 推進器と舵（水の中から見える）
  const screws = [];
  for (const side of type === 'cargo' ? [0] : [-1, 1]) { const p = propeller(spec.draft * (type === 'cargo' ? 0.42 : 0.33), 5); p.position.set(side * B * 0.22, -spec.draft * 0.68, L * 0.455); g.add(p); screws.push(p); }
  add(new THREE.BoxGeometry(0.6, spec.draft * 0.75, L * 0.025), dark, 0, -spec.draft * 0.55, L * 0.485);
  Object.assign(g.userData, { type, screws, rudders: [], bowPlanes: [], ship: true });
  return g;
}

// 線だけの船（ソナーで推定した影）
export function shipOutline(type) { return new THREE.WireframeGeometry(hull({ ...SHIPS[type], ...LOOK[type] }, { high: 9 })); }

// ─────────────────────────────── 係維機雷

export function makeMine(tune = (m) => m, chain = 60) {
  const g = new THREE.Group();
  const iron = tune(new THREE.MeshStandardMaterial({ color: '#3a3532', metalness: 0.5, roughness: 0.7 }));
  const rust = tune(new THREE.MeshStandardMaterial({ color: '#8a4a2a', metalness: 0.3, roughness: 0.8 }));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(2.2, 24, 18), iron));
  const band = new THREE.Mesh(new THREE.TorusGeometry(2.22, 0.12, 8, 32), rust); band.rotation.x = HALF; g.add(band);
  for (let i = 0; i < 14; i += 1) {   // 触ると爆発する角
    const y = 1 - (i / 13) * 1.5; const r = Math.sqrt(Math.max(0, 1 - y * y)); const t = i * 2.4;
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.9, 8), rust);
    horn.position.set(Math.cos(t) * r, y, Math.sin(t) * r).multiplyScalar(2.5);
    horn.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), horn.position.clone().normalize());
    g.add(horn);
  }
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, chain, 6), iron); rope.position.y = -chain / 2 - 2; g.add(rope);
  return g;
}

// ─────────────────────────────── 巡航ミサイル

export function makeMissile(tune = (m) => m) {
  const g = new THREE.Group();
  const white = tune(new THREE.MeshStandardMaterial({ color: '#c9d2d4', metalness: 0.3, roughness: 0.4 }));
  const dark = tune(new THREE.MeshStandardMaterial({ color: '#2b3236', metalness: 0.4, roughness: 0.5 }));
  const add = (geometry, m, x, y, z, rx = 0, rz = 0) => { const mesh = new THREE.Mesh(geometry, m); mesh.position.set(x, y, z); mesh.rotation.set(rx, 0, rz); g.add(mesh); return mesh; };
  add(new THREE.CylinderGeometry(0.27, 0.27, 5, 18), white, 0, 0, 0, HALF); add(new THREE.SphereGeometry(0.27, 18, 12), dark, 0, 0, -2.5).scale.z = 2.4;
  add(new THREE.BoxGeometry(2.9, 0.06, 0.45), white, 0, 0, 0); add(new THREE.BoxGeometry(0.4, 0.3, 0.9), dark, 0, -0.32, 0.8);
  for (let i = 0; i < 4; i += 1) add(new THREE.BoxGeometry(0.05, 0.75, 0.5), dark, Math.sin(i * HALF) * 0.5, Math.cos(i * HALF) * 0.5, 2.3, 0, -i * HALF);
  add(new THREE.CylinderGeometry(0.2, 0.24, 0.5, 14), dark, 0, 0, 2.7, HALF);
  return g;
}

// ─────────────────────────────── 陸の基地（地面が y = 0）

export function makeBase(kind, tune = (m) => m) {
  const g = new THREE.Group();
  const mat = (color, metalness = 0.1, roughness = 0.8) => tune(new THREE.MeshStandardMaterial({ color, metalness, roughness }));
  const wall = mat('#b3b6ac'); const roof = mat('#5b6462'); const steel = mat('#7f8c91', 0.5, 0.5); const white = mat('#e6ebe8'); const dark = mat('#252c2e');
  const add = (geometry, m, x, y, z, rx = 0, ry = 0, rz = 0, parent = g) => { const mesh = new THREE.Mesh(geometry, m); mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const house = (w, h, d, x, z) => { add(new THREE.BoxGeometry(w, h + 20, d), wall, x, h / 2 - 10, z); add(new THREE.BoxGeometry(w + 1, 1, d + 1), roof, x, h + 0.5, z); for (let i = 0; i < w / 6 - 1; i += 1) add(new THREE.BoxGeometry(2.4, 1.6, 0.4), dark, x - w / 2 + 5 + i * 6, h * 0.62, z + d / 2); };
  add(new THREE.CylinderGeometry(95, 130, 40, 40), mat('#6d6a5c'), 0, -20.5, 0);
  if (kind === 'radar') {
    house(46, 12, 22, 0, 22); house(26, 8, 16, -44, 30);
    for (const [x, z, r] of [[-30, -8, 13], [38, -12, 17]]) { add(new THREE.CylinderGeometry(r * 0.7, r * 0.78, 14, 24), wall, x, 7, z); add(new THREE.IcosahedronGeometry(r, 2), white, x, 14 + r * 0.72, z); }
    const dish = new THREE.Group(); dish.position.set(4, 32, -4); add(new THREE.CylinderGeometry(3, 5, 30, 12), steel, 4, 16, -4);
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(16, 32, 12, 0, Math.PI * 2, 0, 0.95), mat('#d6dcda', 0.3)); bowl.material.side = THREE.DoubleSide; bowl.rotation.x = -HALF; bowl.position.z = -10; dish.add(bowl); add(new THREE.CylinderGeometry(0.4, 0.4, 14, 8), steel, 0, 0, 4, HALF, 0, 0, dish); dish.rotation.x = -0.25; g.add(dish); g.userData.spin = dish;
    for (const x of [-72, 70]) for (let i = 0; i < 6; i += 1) add(new THREE.BoxGeometry(10 - i, 0.7, 0.7), steel, x, 6 + i * 8, 10); for (const x of [-72, 70]) add(new THREE.CylinderGeometry(0.6, 2.4, 52, 4), steel, x, 26, 10);
  } else {
    // 弾道ミサイルの発射場：並んだ発射台と管制塔、燃料のタンク
    house(50, 14, 20, -6, 40); add(new THREE.CylinderGeometry(5, 7, 34, 20), wall, 50, 17, 34); add(new THREE.CylinderGeometry(9, 7, 7, 20), dark, 50, 37, 34);
    for (let i = 0; i < 3; i += 1) { const x = -48 + i * 44; add(new THREE.CylinderGeometry(9, 11, 5, 8), roof, x, 2.5, -12); add(new THREE.CylinderGeometry(3, 3, 34, 20), white, x, 22, -12); add(new THREE.ConeGeometry(3, 9, 20), mat('#a8261c'), x, 43.5, -12); for (const s of [-1, 1]) add(new THREE.BoxGeometry(1.6, 40, 1.6), steel, x + 8, 20, -12 + s * 3); for (let k = 0; k < 6; k += 1) add(new THREE.BoxGeometry(5, 0.6, 5), steel, x + 6, 6 + k * 6.5, -12); }
    for (let i = 0; i < 4; i += 1) add(new THREE.CylinderGeometry(8, 8, 10, 28), white, -66 + i * 19, 5, 66);
  }
  return g;
}
