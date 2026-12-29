// 畑の勇者：3Dの形を作る部分。画像や外部の3Dデータは使わず、丸や筒を組み合わせ、頂点に色を塗って作る。
// 形の部品は「1つの手足＝1つの形」にまとめる（描く回数を減らし、スマホでも軽くするため）。
import * as THREE from './three.module.min.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const tmpColor = new THREE.Color();

// ─────────────────────────────── 材質

// 輪郭がほんのり明るくなる光（逆光）を足す。キャラクターが背景から浮き立って見える
function addRimLight(material, strength = 0.35) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
       outgoingLight += rim * ${strength.toFixed(2)} * (diffuseColor.rgb * 0.7 + 0.3);
       #include <opaque_fragment>`,
    );
  };
  material.customProgramCacheKey = () => `rim${strength}`;
  return material;
}

const makeSkin = () => ({
  glossy: addRimLight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0, envMapIntensity: 0.6 })),
  matte: addRimLight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.35 }), 0.25),
});

// ─────────────────────────────── 形をまとめる道具

// add() で足した形を、材質（つやあり・つやなし）ごとに1つの形へまとめる
export class Shape {
  constructor() { this.lists = { glossy: [], matte: [] }; }

  // color は色の文字列か、(x, y, z) を受けて色を返す関数。位置は形そのものの座標（動かす前）
  add(geometry, color, { at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1], glossy = false } = {}) {
    const source = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    const pos = source.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      tmpColor.set(typeof color === 'function' ? color(pos.getX(i), pos.getY(i), pos.getZ(i)) : color);
      tmpColor.toArray(colors, i * 3);
    }
    source.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const size = typeof scale === 'number' ? [scale, scale, scale] : scale;
    source.applyMatrix4(new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn, 'YXZ')), V(...size)));
    this.lists[glossy ? 'glossy' : 'matte'].push(source);
    return this;
  }

  geometry(kind = 'matte') { return mergeAll(this.lists[kind]); }

  // Object3D にする
  build(skin) {
    const group = new THREE.Group();
    for (const kind of ['glossy', 'matte']) {
      if (!this.lists[kind].length) continue;
      const mesh = new THREE.Mesh(mergeAll(this.lists[kind]), skin[kind]);
      mesh.castShadow = true;
      group.add(mesh);
    }
    return group;
  }
}

function mergeAll(list) {
  const total = list.reduce((sum, geometry) => sum + geometry.attributes.position.count, 0);
  const merged = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const data = new Float32Array(total * 3);
    let offset = 0;
    for (const geometry of list) {
      data.set(geometry.attributes[name].array, offset);
      offset += geometry.attributes[name].array.length;
    }
    merged.setAttribute(name, new THREE.BufferAttribute(data, 3));
  }
  list.forEach((geometry) => geometry.dispose());
  return merged;
}

export const ball = (r = 1, detail = 16) => new THREE.SphereGeometry(r, detail, Math.round(detail * 0.75));
export const tube = (top, bottom, height, sides = 12) => new THREE.CylinderGeometry(top, bottom, height, sides);
const capsule = (r, length) => new THREE.CapsuleGeometry(r, length, 5, 10);

// 半径と高さの並びを、なめらかな回転体にする
function lathe(points, sides = 28, rows = 26) {
  const curve = new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y)));
  const profile = curve.getPoints(rows).map((p) => new THREE.Vector2(Math.max(0.0001, p.x), p.y));
  return new THREE.LatheGeometry(profile, sides);
}

// 頂点を動かして形をゆがめる
export function warp(geometry, fn) {
  const pos = geometry.attributes.position;
  const v = V(0, 0, 0);
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    fn(v);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// 葉。根元が原点で、+Y へ伸び、先が +Z へ反る
export function leaf(length, width, bend = 0.4) {
  const geometry = new THREE.PlaneGeometry(1, 1, 6, 8);
  return warp(geometry, (v) => {
    const t = v.y + 0.5;
    const w = Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)), 0.75) * width;
    const x = v.x * w;
    v.set(x, t * length, bend * t * t * length + Math.abs(v.x) * w * 0.35);
  });
}

const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), Math.min(1, Math.max(0, t)));

// ─────────────────────────────── 顔と手足（野菜に共通）

function addFace(shape, { y, z, gap = 0.2, size = 0.1, tilt = 0, cheek = '#ff9a8a', mouthY = 0.17, brow = null }) {
  for (const side of [-1, 1]) {
    const turn = [tilt, side * 0.28, 0];
    shape.add(ball(size, 14), '#2a1d1a', { at: [side * gap, y, z], turn, scale: [0.82, 1.22, 0.45], glossy: true });
    shape.add(ball(size * 0.36, 8), '#ffffff', { at: [side * gap + size * 0.18, y + size * 0.5, z + size * 0.42], scale: [1, 1, 0.5], glossy: true });
    shape.add(ball(size * 0.18, 8), '#ffffff', { at: [side * gap - size * 0.25, y - size * 0.45, z + size * 0.42], scale: [1, 1, 0.5], glossy: true });
    shape.add(ball(size * 0.8, 10), cheek, { at: [side * (gap + size * 1.35), y - size * 1.4, z - size * 0.42], turn, scale: [1.1, 0.7, 0.3] });
    if (brow) shape.add(capsule(size * 0.17, size * 1.1), brow, { at: [side * gap, y + size * 1.75, z - size * 0.02], turn: [tilt, 0, Math.PI / 2 - side * 0.28] });
  }
  shape.add(new THREE.TorusGeometry(size * 0.55, size * 0.15, 6, 12, Math.PI), '#5a2320', { at: [0, y - mouthY + size * 0.45, z + 0.02], turn: [tilt, 0, Math.PI] });
}

// 手足。肩・腰を軸に回せるよう、それぞれ別の部品にする
function makeLimb(skin, color, { r = 0.075, length = 0.22, tip = '#ffffff', tipSize = 0.11, foot = false }) {
  const shape = new Shape();
  shape.add(capsule(r, length), color, { at: [0, -length / 2, 0] });
  if (foot) shape.add(ball(tipSize, 12), tip, { at: [0, -length - 0.04, 0.05], scale: [1, 0.72, 1.4], glossy: true });
  else shape.add(ball(tipSize, 12), tip, { at: [0, -length - 0.03, 0] });
  return shape.build(skin);
}

function assemble(shape, limbs, { armY, armX, legX = 0.18, legY = 0.3, look }) {
  const skin = makeSkin();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.add(shape.build(skin));
  const parts = {};
  if (limbs) {
    for (const [name, side] of [['armL', -1], ['armR', 1]]) {
      const arm = makeLimb(skin, limbs.arm, { tip: limbs.hand, r: limbs.r, length: 0.2 });
      arm.position.set(side * armX, armY, 0.04);
      arm.rotation.z = side * 0.65;
      body.add(arm);
      parts[name] = arm;
    }
    for (const [name, side] of [['legL', -1], ['legR', 1]]) {
      const leg = makeLimb(skin, limbs.arm, { tip: limbs.shoe, r: limbs.r, length: 0.17, tipSize: 0.13, foot: true });
      leg.position.set(side * legX, legY, 0);
      root.add(leg);
      parts[name] = leg;
    }
  }
  root.userData = { body, parts, skin, look, phase: Math.random() * 6 };
  return root;
}

// ─────────────────────────────── 野菜

const VEGGIE_SHAPES = {
  tomato(shape) {
    const skinColor = (x, y) => mix('#e2301f', '#ff6a3a', (y + 0.1) * 0.9 - 0.1);
    shape.add(warp(ball(0.62, 36), (v) => {
      const angle = Math.atan2(v.x, v.z);
      const up = Math.abs(v.y) / 0.62;
      const lobe = 1 + 0.045 * Math.cos(angle * 5) * (0.4 + up * 0.6);
      v.x *= lobe; v.z *= lobe;
      v.y = v.y * 0.84 - (v.y > 0 ? 0.13 * Math.exp(-(v.x * v.x + v.z * v.z) * 14) : 0);
    }), skinColor, { at: [0, 0.82, 0], glossy: true });
    for (let i = 0; i < 6; i += 1) {
      shape.add(leaf(0.46, 0.2, 0.55), (x, y) => mix('#2f8a35', '#6cc24a', y * 2), { at: [0, 1.27, 0], turn: [1.15, (i / 6) * Math.PI * 2 + 0.3, 0], scale: 1 });
    }
    shape.add(tube(0.035, 0.055, 0.2), '#3c7a2c', { at: [0.02, 1.36, 0], turn: [0.1, 0, -0.2] });
    addFace(shape, { y: 0.88, z: 0.59, gap: 0.2, size: 0.1, brow: '#7a1a12' });
    return { armY: 0.8, armX: 0.58, top: 1.3, limbs: { arm: '#4a9a3c', hand: '#ffffff', shoe: '#7a4326' } };
  },

  eggplant(shape) {
    const skinColor = (x, y) => mix('#3b1f6e', '#7a4fc0', y * 0.8 - 0.35);
    shape.add(warp(lathe([[0, 0.24], [0.36, 0.3], [0.5, 0.56], [0.44, 0.92], [0.31, 1.24], [0.25, 1.46], [0, 1.54]], 32), (v) => { v.z -= Math.max(0, v.y - 0.9) ** 2 * 0.25; }), skinColor, { glossy: true });
    for (let i = 0; i < 5; i += 1) {
      shape.add(leaf(0.44, 0.27, 0.35), (x, y) => mix('#3a6a3a', '#7aa84e', y * 2), { at: [0, 1.53, -0.1], turn: [2.35, (i / 5) * Math.PI * 2, 0] });
    }
    shape.add(tube(0.05, 0.09, 0.28), '#5c8a44', { at: [0.02, 1.62, -0.12], turn: [-0.3, 0, -0.25] });
    addFace(shape, { y: 0.9, z: 0.42, gap: 0.17, size: 0.095, tilt: -0.15, cheek: '#c87ad0', brow: '#1d0f3c' });
    return { armY: 0.8, armX: 0.44, top: 1.55, limbs: { arm: '#5a3a9a', hand: '#efe6ff', shoe: '#2f6a5a' } };
  },

  carrot(shape) {
    const skinColor = (x, y) => (Math.abs(Math.sin(y * 17 + Math.sin(Math.atan2(x, 0.4) * 2) * 0.6)) < 0.1 ? '#e0701c' : mix('#f07a1a', '#ff9f3e', y - 0.3));
    shape.add(lathe([[0, 0.12], [0.16, 0.2], [0.28, 0.48], [0.39, 0.85], [0.43, 1.12], [0.34, 1.3], [0, 1.34]], 32), skinColor, { glossy: true });
    for (let i = 0; i < 9; i += 1) {
      const angle = (i / 9) * Math.PI * 2;
      const tilt = i % 3 === 0 ? 0.1 : 0.42;
      shape.add(leaf(0.62 + (i % 3) * 0.1, 0.2, 0.3), (x, y) => mix('#2f8f3a', '#86d456', y * 1.6), { at: [0, 1.28, 0], turn: [tilt, angle, 0] });
    }
    addFace(shape, { y: 0.98, z: 0.38, gap: 0.16, size: 0.095, cheek: '#ff6a4a', brow: '#8a3a0c' });
    return { armY: 0.84, armX: 0.38, legX: 0.14, top: 1.32, limbs: { arm: '#e8842a', hand: '#fff3e0', shoe: '#3f7a3a' } };
  },

  daikon(shape) {
    const skinColor = (x, y) => mix('#fbfbf2', '#b8dc8a', (y - 0.95) * 2.2);
    shape.add(lathe([[0, 0.16], [0.2, 0.22], [0.36, 0.44], [0.42, 0.8], [0.41, 1.2], [0.33, 1.42], [0, 1.47]], 30), skinColor, { glossy: true });
    for (let i = 0; i < 8; i += 1) {
      shape.add(leaf(0.66, 0.26, 0.5), (x, y) => mix('#c8e6a0', '#3f9a42', y * 2), { at: [0, 1.42, 0], turn: [i % 2 ? 0.55 : 0.2, (i / 8) * Math.PI * 2, 0] });
    }
    addFace(shape, { y: 0.92, z: 0.4, gap: 0.16, size: 0.092, cheek: '#ffc0b8' });
    return { armY: 0.78, armX: 0.4, legX: 0.15, top: 1.45, limbs: { arm: '#eef0dc', hand: '#ffffff', shoe: '#4a7ab8' } };
  },

  broccoli(shape) {
    shape.add(lathe([[0, 0.22], [0.3, 0.26], [0.35, 0.5], [0.33, 0.85], [0.42, 1.1], [0, 1.2]], 26), (x, y) => mix('#a8d47a', '#d0ea9e', y));
    const bumps = [[0, 1.42, 0, 0.44]];
    for (let i = 0; i < 7; i += 1) bumps.push([Math.sin((i / 7) * 6.283) * 0.4, 1.22 + (i % 2) * 0.06, Math.cos((i / 7) * 6.283) * 0.4, 0.29]);
    for (let i = 0; i < 5; i += 1) bumps.push([Math.sin((i / 5) * 6.283 + 0.5) * 0.27, 1.55, Math.cos((i / 5) * 6.283 + 0.5) * 0.27, 0.24]);
    for (const [x, y, z, r] of bumps) {
      shape.add(warp(ball(r, 20), (v) => {
        const n = Math.sin(v.x * 34) * Math.sin(v.y * 34) * Math.sin(v.z * 34);
        v.multiplyScalar(1 + n * 0.1);
      }), (px, py) => mix('#23702f', '#5cb84c', py / r * 0.5 + 0.45), { at: [x, y, z] });
    }
    addFace(shape, { y: 0.74, z: 0.33, gap: 0.14, size: 0.088, cheek: '#ffb08a' });
    return { armY: 0.66, armX: 0.34, legX: 0.14, top: 1.78, limbs: { arm: '#a4cf78', hand: '#f4ffe0', shoe: '#b0503a' } };
  },

  pumpkin(shape) {
    shape.add(warp(ball(0.7, 48), (v) => {
      const angle = Math.atan2(v.x, v.z);
      const rib = 1 - 0.1 * Math.pow(Math.abs(Math.cos(angle * 5)), 6);
      const inner = Math.exp(-(v.x * v.x + v.z * v.z) * 9);
      v.x *= rib * 1.06; v.z *= rib * 1.0;
      v.y = v.y * 0.76 - Math.sign(v.y) * inner * 0.14;
    }), (x, y, z) => mix('#c65a14', '#ff9a2e', Math.pow(Math.abs(Math.sin(Math.atan2(x, z) * 5)), 0.6)), { at: [0, 0.82, 0], glossy: true });
    shape.add(warp(tube(0.07, 0.14, 0.34, 8), (v) => { v.x += (v.y + 0.17) ** 2 * 0.9; }), '#6a8a3a', { at: [0, 1.36, 0] });
    shape.add(leaf(0.5, 0.4, 0.4), (x, y) => mix('#3a7a34', '#74b848', y * 2), { at: [-0.05, 1.28, 0], turn: [1.1, -1.9, 0] });
    shape.add(new THREE.TorusGeometry(0.1, 0.018, 6, 16, 5), '#5c9a40', { at: [0.2, 1.38, 0.1], turn: [0.4, 0.8, 0] });
    addFace(shape, { y: 0.88, z: 0.65, gap: 0.22, size: 0.105, cheek: '#ff7a4a', brow: '#7a3208' });
    return { armY: 0.76, armX: 0.68, legX: 0.24, top: 1.32, limbs: { arm: '#7aa048', hand: '#fff0d0', shoe: '#5a3a68', r: 0.09 } };
  },

  corn(shape) {
    const body = lathe([[0, 0.22], [0.3, 0.28], [0.4, 0.6], [0.38, 1.0], [0.28, 1.38], [0.12, 1.62], [0, 1.66]], 60, 60);
    shape.add(warp(body, (v) => {
      const angle = Math.atan2(v.x, v.z);
      const bump = 1 + 0.045 * Math.abs(Math.sin(angle * 9)) * Math.abs(Math.sin(v.y * 24));
      v.x *= bump; v.z *= bump;
    }), (x, y, z) => mix('#dc9414', '#ffe05a', Math.min(Math.abs(Math.sin(Math.atan2(x, z) * 9)), Math.abs(Math.sin(y * 24))) * 1.5), { glossy: true });
    for (const [angle, tilt, size] of [[Math.PI, -0.05, 1.3], [Math.PI * 0.62, 0.12, 1.15], [-Math.PI * 0.62, 0.12, 1.15], [1.15, 0.34, 0.75], [-1.15, 0.34, 0.75]]) {
      shape.add(leaf(size, 0.5, 0.18), (x, y) => mix('#5aa03c', '#b4e070', y), { at: [Math.sin(angle) * 0.24, 0.3, Math.cos(angle) * 0.24], turn: [tilt, angle, 0] });
    }
    for (let i = 0; i < 9; i += 1) shape.add(capsule(0.014, 0.26), i % 2 ? '#c87838' : '#e8b468', { at: [Math.sin(i * 2.4) * 0.05, 1.72, Math.cos(i * 2.4) * 0.05], turn: [Math.cos(i * 2.4) * 0.6, 0, -Math.sin(i * 2.4) * 0.6] });
    addFace(shape, { y: 0.96, z: 0.38, gap: 0.16, size: 0.095, cheek: '#ff9a5a', brow: '#8a5a10' });
    return { armY: 0.76, armX: 0.42, legX: 0.15, top: 1.6, limbs: { arm: '#7ab84a', hand: '#fffbe0', shoe: '#b8482c' } };
  },
};

// 野菜を作る。stage は 0:若葉 1:完熟（葉のマント） 2:伝説（金の冠も）
//   wild … 野良（くすんだ色） / shiny … 色違い / old … 枯れどき（葉も体も色あせる）
export function makeVeggie(kind, stage = 0, { wild = false, shiny = false, old = false } = {}) {
  const shape = new Shape();
  const info = VEGGIE_SHAPES[kind](shape);
  if (stage >= 1) {
    // 葉のマント（背中側）
    const cape = stage >= 2 ? ['#b8322e', '#f08a3a'] : ['#2f7a4a', '#8ed06a'];
    const backZ = -info.armX * 0.92;
    shape.add(warp(new THREE.PlaneGeometry(1, 1, 10, 8), (v) => {
      const down = 0.5 - v.y;
      const width = info.armX * (1.25 + down * 0.8);
      const x = v.x * 2;
      v.set(x * width * 0.5 * 1.1, -down * 0.72, -Math.cos(x * 1.1) * 0.12 - down * 0.3 + Math.cos(x * 9) * 0.03 * down);
    }), (x, y) => mix(cape[0], cape[1], -y * 1.2), { at: [0, info.armY + 0.24, backZ] });
    for (const side of [-1, 1]) shape.add(ball(0.06, 10), '#f6c945', { at: [side * info.armX * 0.62, info.armY + 0.24, backZ - 0.02], glossy: true });
  }
  if (stage >= 2) {
    // 金の冠
    const y = info.top + 0.1;
    shape.add(new THREE.CylinderGeometry(0.24, 0.21, 0.12, 20, 1, true), '#f6c02e', { at: [0, y, 0], glossy: true });
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      shape.add(new THREE.ConeGeometry(0.06, 0.16, 8), '#ffd84a', { at: [Math.sin(angle) * 0.235, y + 0.12, Math.cos(angle) * 0.235], glossy: true });
      shape.add(ball(0.03, 8), i % 2 ? '#ff5a5a' : '#5ad0ff', { at: [Math.sin(angle) * 0.235, y + 0.01, Math.cos(angle) * 0.235], glossy: true });
    }
  }
  const model = assemble(shape, { r: 0.07, ...info.limbs }, { armY: info.armY, armX: info.armX, legX: info.legX, look: 'veggie' });
  if (wild) for (const material of Object.values(model.userData.skin)) material.color.set('#c8c0a0');   // 野良は少しくすんだ色
  if (old && !wild) for (const material of Object.values(model.userData.skin)) material.color.set('#d2bd94');
  if (shiny) shiftHue(model.userData.body, kind);
  model.userData.height = info.top + 0.3;
  return model;
}

// 色違い：体の色合いだけをずらす（目・手・頬など、色のうすい所や暗い所はそのまま）
const SHINY_HUE = { tomato: 0.12, eggplant: 0.6, carrot: 0.82, daikon: 0.68, broccoli: 0.4, pumpkin: 0.45, corn: 0.7 };
function shiftHue(body, kind) {
  const hsl = {};
  body.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const colors = mesh.geometry.attributes.color;
    for (let i = 0; i < colors.count; i += 1) {
      tmpColor.fromBufferAttribute(colors, i).getHSL(hsl);
      if (hsl.l < 0.03 || hsl.s < 0.15) continue;
      tmpColor.setHSL((hsl.h + SHINY_HUE[kind]) % 1, hsl.s, hsl.l);
      colors.setXYZ(i, tmpColor.r, tmpColor.g, tmpColor.b);
    }
  });
}

// ─────────────────────────────── 虫や動物

function foeEyes(shape, { y, z, gap, size, angry = true, white = '#fffdf0' }) {
  for (const side of [-1, 1]) {
    shape.add(ball(size, 14), white, { at: [side * gap, y, z], scale: [1, 1.1, 0.7], glossy: true });
    shape.add(ball(size * 0.55, 10), '#2a1420', { at: [side * gap * 0.92, y, z + size * 0.52], scale: [0.9, 1.2, 0.5], glossy: true });
    shape.add(ball(size * 0.18, 6), '#ffffff', { at: [side * gap * 0.92 + size * 0.15, y + size * 0.3, z + size * 0.78], glossy: true });
    if (angry) shape.add(capsule(size * 0.2, size * 1.5), '#3a2420', { at: [side * gap, y + size * 1.05, z + size * 0.35], turn: [0, 0, Math.PI / 2 + side * 0.42] });
  }
}

function crown(shape, y, z, size) {
  shape.add(new THREE.CylinderGeometry(size, size * 0.86, size * 0.5, 16, 1, true), '#f6c02e', { at: [0, y, z], glossy: true });
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    shape.add(new THREE.ConeGeometry(size * 0.28, size * 0.75, 7), '#ffd84a', { at: [Math.sin(angle) * size, y + size * 0.5, z + Math.cos(angle) * size], glossy: true });
  }
}

const FOE_SHAPES = {
  caterpillar(shape, tint, boss) {
    const dark = mix(tint, '#1c3a1c', 0.35);
    for (let i = 4; i >= 0; i -= 1) {
      const r = 0.4 - i * 0.03;
      const z = 0.25 - i * 0.42;
      const y = 0.4 + (i === 0 ? 0.24 : Math.sin(i * 1.4) * 0.1);
      shape.add(ball(r, 20), (x, py) => (py < -r * 0.45 ? mix(tint, '#fff6c0', 0.6) : i % 2 ? dark : new THREE.Color(tint)), { at: [0, y, z], glossy: true });
      if (i > 0) {
        for (const side of [-1, 1]) {
          shape.add(ball(0.09, 8), '#e8b45a', { at: [side * r * 0.7, 0.09, z], scale: [1, 1, 1.2] });
          shape.add(ball(0.06, 8), '#ffe070', { at: [side * r * 0.82, y + 0.14, z], glossy: true });
        }
      }
    }
    for (const side of [-1, 1]) {
      shape.add(capsule(0.025, 0.28), '#5a3a20', { at: [side * 0.16, 1.08, 0.25], turn: [0.2, 0, -side * 0.4] });
      shape.add(ball(0.065, 10), '#ff7a5a', { at: [side * 0.23, 1.25, 0.28], glossy: true });
    }
    foeEyes(shape, { y: 0.72, z: 0.55, gap: 0.16, size: 0.13 });
    shape.add(new THREE.TorusGeometry(0.09, 0.022, 6, 12, Math.PI), '#4a1a1a', { at: [0, 0.46, 0.62], turn: [0.2, 0, 0] });
    if (boss) crown(shape, 1.1, 0.22, 0.2);
    return 1.3;
  },

  beetle(shape, tint) {
    const shell = warp(ball(0.56, 30), (v) => { v.y = v.y > 0 ? v.y * 0.95 : v.y * 0.35; v.z *= 1.15; });
    shape.add(shell, (x, y, z) => {
      if (y < 0) return '#2c2430';
      if (Math.abs(x) < 0.028) return '#2c2430';
      const spots = [[0.27, 0.2], [0.33, -0.22], [0.14, -0.45], [0.16, 0.45]];
      if (spots.some(([sx, sz]) => Math.hypot(Math.abs(x) - sx, z - sz) < 0.1)) return '#2c2430';
      return mix(tint, '#ffffff', y * 0.35);
    }, { at: [0, 0.38, -0.1], glossy: true });
    shape.add(ball(0.32, 20), '#352b3a', { at: [0, 0.42, 0.5], glossy: true });
    for (const side of [-1, 1]) {
      shape.add(capsule(0.022, 0.24), '#352b3a', { at: [side * 0.14, 0.78, 0.6], turn: [0.35, 0, -side * 0.4] });
      shape.add(ball(0.05, 8), tint, { at: [side * 0.21, 0.92, 0.66], glossy: true });
      for (let i = 0; i < 3; i += 1) shape.add(capsule(0.04, 0.26), '#2c2430', { at: [side * 0.54, 0.16, 0.28 - i * 0.34], turn: [0, 0, side * 0.85] });
    }
    foeEyes(shape, { y: 0.47, z: 0.72, gap: 0.14, size: 0.115 });
    return 1.1;
  },

  slug(shape, tint, boss) {
    const flesh = (x, y) => mix(mix(tint, '#2a1a4a', 0.25), mix(tint, '#ffffff', 0.4), y * 1.2);
    shape.add(warp(ball(0.5, 28), (v) => { v.y = Math.max(-0.16, v.y * 0.72); v.z *= 1.75; v.x *= v.z < 0 ? 1 - Math.min(0.6, v.z * v.z * 0.7) : 0.95; }), flesh, { at: [0, 0.2, -0.2], glossy: true });
    shape.add(lathe([[0, 0], [0.34, 0.02], [0.33, 0.3], [0.29, 0.6], [0.16, 0.78], [0, 0.82]], 24), flesh, { at: [0, 0.14, 0.32], turn: [0.12, 0, 0], glossy: true });
    for (let i = 0; i < 5; i += 1) shape.add(ball(0.09, 10), mix(tint, '#ffffff', 0.55), { at: [Math.sin(i * 2.2) * 0.2, 0.52 - i * 0.025, -0.1 - i * 0.16], scale: [1, 0.4, 1], glossy: true });
    for (const side of [-1, 1]) {
      shape.add(capsule(0.05, 0.26), tint, { at: [side * 0.16, 1.02, 0.42], turn: [0.1, 0, -side * 0.35], glossy: true });
    }
    foeEyes(shape, { y: 1.24, z: 0.45, gap: 0.22, size: 0.13, angry: false });
    shape.add(new THREE.TorusGeometry(0.1, 0.024, 6, 12, Math.PI), '#3a1a4a', { at: [0, 0.6, 0.69], turn: [0, 0, 0] });
    if (boss) crown(shape, 1.0, 0.36, 0.17);
    return 1.4;
  },

  mushroom(shape, tint) {
    shape.add(lathe([[0, 0.02], [0.28, 0.05], [0.32, 0.25], [0.25, 0.55], [0.28, 0.75], [0, 0.8]], 22), (x, y) => mix('#e0c8a0', '#fff4dc', y));
    shape.add(lathe([[0, 0.02], [0.4, -0.04], [0.68, 0.02], [0.64, 0.24], [0.4, 0.5], [0, 0.6]], 30), (x, y) => (y < 0.005 ? '#e8cfa8' : mix(mix(tint, '#5a0c14', 0.25), tint, y * 2.4)), { at: [0, 0.68, 0], glossy: true });
    for (const [angle, up, r] of [[0.3, 0.32, 0.1], [1.6, 0.2, 0.09], [2.8, 0.35, 0.11], [4.2, 0.22, 0.1], [5.3, 0.36, 0.08], [0.9, 0.52, 0.07]]) {
      const radius = 0.66 * Math.sqrt(Math.max(0, 1 - (up / 0.62) ** 2));
      shape.add(ball(r, 12), '#fff6e4', { at: [Math.sin(angle) * radius, 0.68 + up, Math.cos(angle) * radius], turn: [0, angle, 0], scale: [1, 0.9, 0.4] });
    }
    foeEyes(shape, { y: 0.48, z: 0.27, gap: 0.12, size: 0.095 });
    for (const side of [-1, 1]) shape.add(ball(0.12, 10), '#c8a070', { at: [side * 0.16, 0.06, 0.08], scale: [1, 0.6, 1.4] });
    return 1.35;
  },

  mole(shape, tint, boss) {
    const fur = (x, y) => mix(mix(tint, '#1a1010', 0.3), mix(tint, '#ffe8d0', 0.22), y * 0.9);
    shape.add(lathe([[0, 0.02], [0.44, 0.08], [0.54, 0.4], [0.46, 0.8], [0.28, 1.08], [0, 1.16]], 28), fur);
    shape.add(ball(0.32, 18), mix(tint, '#ffe8d0', 0.6), { at: [0, 0.42, 0.27], scale: [1, 1.05, 0.95] });
    shape.add(ball(0.2, 16), mix(tint, '#ffe8d0', 0.5), { at: [0, 0.78, 0.4], scale: [1.1, 0.8, 1.2] });
    shape.add(ball(0.095, 12), '#ff7a8a', { at: [0, 0.83, 0.64], glossy: true });
    foeEyes(shape, { y: 0.95, z: 0.32, gap: 0.16, size: 0.075 });
    for (const side of [-1, 1]) {
      shape.add(ball(0.17, 12), '#f0b8a8', { at: [side * 0.55, 0.52, 0.22], scale: [0.7, 1.1, 1] });
      for (let i = 0; i < 3; i += 1) shape.add(new THREE.ConeGeometry(0.045, 0.2, 7), '#fff4e0', { at: [side * 0.58, 0.44 + i * 0.09, 0.43], turn: [1.6, 0, 0], glossy: true });
      shape.add(ball(0.15, 10), '#f0b8a8', { at: [side * 0.25, 0.07, 0.2], scale: [1, 0.55, 1.5] });
    }
    // 工事用のかぶと
    shape.add(new THREE.SphereGeometry(0.31, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), boss ? '#c8302c' : '#f2c230', { at: [0, 1.0, 0.02], glossy: true });
    shape.add(tube(0.38, 0.38, 0.04, 22), boss ? '#a02420' : '#d8a418', { at: [0, 1.0, 0.05], glossy: true });
    if (boss) {
      for (const side of [-1, 1]) shape.add(new THREE.ConeGeometry(0.07, 0.42, 10), '#ffd84a', { at: [side * 0.2, 1.36, 0.12], turn: [0, 0, -side * 0.55], glossy: true });
      shape.add(ball(0.08, 10), '#ffd84a', { at: [0, 1.18, 0.29], glossy: true });
    }
    return 1.45;
  },

  crow(shape, tint, boss) {
    const feather = (x, y) => mix(tint, '#7a86c8', y * 0.5 + 0.08);
    shape.add(warp(ball(0.46, 26), (v) => { v.z *= 1.25; v.y += v.z * -0.12; }), feather, { at: [0, 0.68, -0.08], glossy: true });
    shape.add(ball(0.31, 22), feather, { at: [0, 1.18, 0.24], glossy: true });
    shape.add(warp(new THREE.ConeGeometry(0.13, 0.46, 12), (v) => { v.z -= Math.max(0, v.y) ** 2 * 0.9; }), '#f0a02c', { at: [0, 1.13, 0.66], turn: [1.65, 0, 0], glossy: true });
    for (let i = -1; i <= 1; i += 1) {
      shape.add(leaf(0.6, 0.2, -0.1), feather, { at: [i * 0.1, 0.62, -0.5], turn: [-1.75, i * -0.28, 0] });
      shape.add(leaf(0.24, 0.1, 0.2), feather, { at: [i * 0.05, 1.44, 0.18], turn: [-0.6, i * 0.5, 0] });
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i += 1) shape.add(leaf(0.85 - i * 0.12, 0.25, 0.12), feather, { at: [side * 0.38, 0.85 - i * 0.07, 0.02 - i * 0.1], turn: [-0.35 - i * 0.12, 0, -side * (1.05 + i * 0.32)] });
      shape.add(tube(0.03, 0.03, 0.3, 8), '#f0a02c', { at: [side * 0.16, 0.15, 0] });
      for (let i = -1; i <= 1; i += 1) shape.add(capsule(0.025, 0.12), '#f0a02c', { at: [side * 0.16 + i * 0.05, 0.03, 0.08], turn: [1.5, 0, i * 0.4] });
    }
    foeEyes(shape, { y: 1.26, z: 0.45, gap: 0.14, size: 0.095, white: boss ? '#ffd84a' : '#fffdf0' });
    if (boss) crown(shape, 1.5, 0.2, 0.17);
    return 1.65;
  },
};

export function makeFoe(info) {
  const shape = new Shape();
  const height = FOE_SHAPES[info.look](shape, info.tint, info.boss);
  const model = assemble(shape, null, { look: info.look });
  model.scale.setScalar(info.size);
  model.userData.height = height * info.size;
  return model;
}

// ─────────────────────────────── 動き

// 立つ・歩く動き。speed は 0（止まる）〜1（走る）
export function animate(model, time, speed = 0) {
  const { body, parts, look, phase } = model.userData;
  const t = time + phase;
  if (look === 'veggie') {
    const step = Math.sin(t * 11) * speed;
    body.position.y = Math.abs(Math.sin(t * 11)) * 0.1 * speed + Math.sin(t * 2.4) * 0.012;
    body.rotation.z = step * 0.07;
    body.rotation.x = speed * 0.1;
    const breathe = Math.sin(t * 2.4) * 0.018 * (1 - speed);
    body.scale.set(1 - breathe, 1 + breathe, 1 - breathe);
    parts.legL.rotation.x = step * 0.9;
    parts.legR.rotation.x = -step * 0.9;
    parts.armL.rotation.x = -step * 0.9;
    parts.armR.rotation.x = step * 0.9;
  } else if (look === 'caterpillar' || look === 'slug') {
    const wave = Math.sin(t * (3 + speed * 4));
    body.scale.set(1 - wave * 0.03, 1 + wave * 0.05, 1 - wave * 0.05);
  } else if (look === 'crow') {
    body.position.y = 0.05 + Math.abs(Math.sin(t * 3)) * 0.08;
    body.rotation.x = Math.sin(t * 3) * 0.06;
  } else {
    body.position.y = Math.abs(Math.sin(t * (2.6 + speed * 5))) * (0.05 + speed * 0.07);
    body.rotation.z = Math.sin(t * (2.6 + speed * 5)) * 0.05;
  }
}

// 攻撃を受けたときに白く光らせる（0〜1）
export function flash(model, amount, color = '#ffffff') {
  for (const material of Object.values(model.userData.skin)) {
    material.emissive.set(color);
    material.emissiveIntensity = amount;
  }
}

export function disposeModel(model) {
  model.traverse((child) => { if (child.isMesh) child.geometry.dispose(); });
  if (model.userData.skin) Object.values(model.userData.skin).forEach((material) => material.dispose());
}

// ─────────────────────────────── 畑の作物と、村のもの

const sceneSkin = makeSkin();

// 育ち具合（0〜1）に応じた作物
export function makeCrop(color, growth) {
  const shape = new Shape();
  const ripe = growth >= 1;
  const size = 0.35 + growth * 0.65;
  const leaves = growth < 0.34 ? 2 : growth < 0.7 ? 5 : 8;
  for (let i = 0; i < leaves; i += 1) {
    shape.add(leaf(0.55 * size, 0.26 * size, 0.5), (x, y) => mix('#2f8a3c', '#96dc5c', y * 2), { at: [0, 0.05, 0], turn: [i % 2 ? 0.75 : 0.3, i * 2.4, 0] });
  }
  if (growth >= 0.7) {
    for (let i = 0; i < 4; i += 1) {
      const r = ripe ? 0.13 : 0.07;
      shape.add(ball(r, 14), (x, y) => mix(color, '#ffffff', y * 2.5), { at: [Math.sin(i * 1.7) * 0.22, 0.3 + (i % 2) * 0.16, Math.cos(i * 1.7) * 0.22], glossy: true });
    }
  }
  return shape.build(sceneSkin);
}

export function makeHouse() {
  const shape = new Shape();
  shape.add(new THREE.BoxGeometry(3.4, 1.9, 2.8), (x, y) => mix('#e8d2a8', '#fff2d6', y + 0.6), { at: [0, 1.1, 0] });
  shape.add(new THREE.BoxGeometry(3.6, 0.3, 3), '#a89a88', { at: [0, 0.15, 0] });
  for (const [x, z] of [[-1.7, -1.4], [1.7, -1.4], [-1.7, 1.4], [1.7, 1.4]]) shape.add(new THREE.BoxGeometry(0.2, 2, 0.2), '#8a5a34', { at: [x, 1.1, z] });
  // 赤い屋根（きのこのように丸みをつける）
  shape.add(warp(new THREE.ConeGeometry(3, 1.9, 40, 10), (v) => {
    const t = (v.y + 0.95) / 1.9;
    v.x *= (1 + Math.sin(t * Math.PI) * 0.32) * 1.02; v.z *= (1 + Math.sin(t * Math.PI) * 0.32) * 0.88;
  }), (x, y, z) => (Math.sin(y * 16) > 0.75 ? '#a83a28' : mix('#c84a30', '#f08050', y * 0.6 + 0.4)), { at: [0, 2.9, 0], glossy: false });
  shape.add(tube(0.2, 0.22, 0.9), '#b89a80', { at: [1, 3.5, -0.4] });
  shape.add(new THREE.BoxGeometry(0.85, 1.35, 0.12), '#7a4a28', { at: [0, 0.95, 1.42] });
  shape.add(new THREE.CylinderGeometry(0.425, 0.425, 0.12, 20, 1, false, 0, Math.PI), '#7a4a28', { at: [0, 1.62, 1.42], turn: [0, Math.PI / 2, Math.PI / 2] });
  shape.add(ball(0.06, 8), '#f6c945', { at: [0.28, 1, 1.52], glossy: true });
  for (const side of [-1, 1]) {
    shape.add(new THREE.BoxGeometry(0.66, 0.62, 0.1), '#8a5a34', { at: [side * 1.08, 1.3, 1.4] });
    shape.add(new THREE.BoxGeometry(0.52, 0.48, 0.12), '#ffe9a0', { at: [side * 1.08, 1.3, 1.41], glossy: true });
    shape.add(new THREE.BoxGeometry(0.05, 0.48, 0.14), '#8a5a34', { at: [side * 1.08, 1.3, 1.41] });
    shape.add(new THREE.BoxGeometry(0.76, 0.18, 0.24), '#a86a3c', { at: [side * 1.08, 0.92, 1.5] });
    for (let i = 0; i < 4; i += 1) shape.add(ball(0.09, 8), ['#ff7a8a', '#ffd84a', '#ff9ad0', '#fff2f0'][i], { at: [side * 1.08 - 0.27 + i * 0.18, 1.06, 1.52] });
  }
  return shape.build(sceneSkin);
}

export function makeScarecrow() {
  const shape = new Shape();
  shape.add(tube(0.06, 0.07, 1.9, 8), '#8a5a34', { at: [0, 0.95, 0] });
  shape.add(tube(0.05, 0.05, 1.9, 8), '#8a5a34', { at: [0, 1.35, 0], turn: [0, 0, Math.PI / 2] });
  shape.add(lathe([[0.34, 0.6], [0.36, 0.85], [0.25, 1.25], [0.16, 1.5], [0, 1.52]], 16), (x, y) => (Math.sin(x * 26) > 0.5 || Math.sin(y * 26) > 0.5 ? '#3f6aa8' : '#6a94cc'));
  for (const side of [-1, 1]) {
    shape.add(tube(0.17, 0.12, 0.6, 12), '#5a84bc', { at: [side * 0.45, 1.35, 0], turn: [0, 0, side * 1.57] });
    for (let i = 0; i < 6; i += 1) shape.add(new THREE.ConeGeometry(0.02, 0.26, 5), '#ecc868', { at: [side * 0.88, 1.35 + Math.sin(i) * 0.07, Math.cos(i) * 0.07], turn: [0, 0, side * -1.4 + (i - 3) * 0.12] });
  }
  shape.add(ball(0.32, 20), (x, y) => mix('#e0bc80', '#f8e0b0', y + 0.5), { at: [0, 1.78, 0] });
  addFace(shape, { y: 1.8, z: 0.29, gap: 0.12, size: 0.06, mouthY: 0.12 });
  shape.add(tube(0.55, 0.58, 0.04, 24), '#d8a848', { at: [0, 1.98, 0], turn: [-0.1, 0, 0.08] });
  shape.add(tube(0.2, 0.32, 0.32, 20), '#e8bc58', { at: [0, 2.14, 0], turn: [-0.1, 0, 0.08] });
  shape.add(tube(0.315, 0.33, 0.07, 20), '#b8322e', { at: [0, 2.03, 0], turn: [-0.1, 0, 0.08] });
  return shape.build(sceneSkin);
}

// 旅立ちの門（つたのからんだ木の門）
export function makeGate(leafColor = '#5fae45') {
  const shape = new Shape();
  for (const side of [-1, 1]) {
    shape.add(tube(0.17, 0.22, 2.7, 10), (x, y) => mix('#6a4428', '#a87848', y * 0.4 + 0.4), { at: [side * 1.35, 1.35, 0] });
    shape.add(ball(0.42, 14), leafColor, { at: [side * 1.35, 0.2, 0], scale: [1, 0.6, 1] });
    shape.add(tube(0.05, 0.05, 0.3, 8), '#3a2a20', { at: [side * 1.35, 2.2, 0.32], turn: [1.57, 0, 0] });
    shape.add(ball(0.15, 12), '#ffd870', { at: [side * 1.35, 1.98, 0.46], glossy: true });
  }
  shape.add(warp(new THREE.BoxGeometry(3.7, 0.28, 0.4, 14, 1, 1), (v) => { v.y += v.x * v.x * 0.05; }), '#b8483a', { at: [0, 2.75, 0] });
  shape.add(new THREE.BoxGeometry(1.5, 0.5, 0.12), '#d8a868', { at: [0, 2.4, 0.18] });
  shape.add(leaf(0.4, 0.26, 0.05), '#3f8a3c', { at: [0, 2.2, 0.26], turn: [0, 0, 0] });
  for (let i = 0; i < 12; i += 1) shape.add(leaf(0.34, 0.2, 0.4), mix(leafColor, '#ffffff', (i % 3) * 0.1), { at: [-1.6 + i * 0.29, 2.92 + ((i * 7) % 5) * 0.02, 0.1], turn: [0.9 + (i % 3) * 0.5, i * 1.3, 0] });
  return shape.build(sceneSkin);
}

export function makeChest() {
  const shape = new Shape();
  shape.add(new THREE.BoxGeometry(0.9, 0.5, 0.6), '#a8683a', { at: [0, 0.27, 0] });
  shape.add(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 18, 1, false, 0, Math.PI), '#c07c44', { at: [0, 0.52, 0], turn: [0, 0, Math.PI / 2] });
  for (const x of [-0.36, 0, 0.36]) shape.add(new THREE.BoxGeometry(0.09, 0.54, 0.65), '#f2c040', { at: [x, 0.27, 0], glossy: true });
  shape.add(new THREE.BoxGeometry(0.2, 0.22, 0.1), '#ffd84a', { at: [0, 0.5, 0.33], glossy: true });
  return shape.build(sceneSkin);
}

export function makeWell() {
  const shape = new Shape();
  for (let row = 0; row < 3; row += 1) {
    for (let i = 0; i < 12; i += 1) {
      const angle = ((i + row * 0.5) / 12) * Math.PI * 2;
      shape.add(new THREE.BoxGeometry(0.4, 0.24, 0.24), mix('#8a8a90', '#c8c8c4', ((i * 5 + row * 3) % 7) / 7), { at: [Math.sin(angle) * 0.7, 0.13 + row * 0.25, Math.cos(angle) * 0.7], turn: [0, angle, 0] });
    }
  }
  shape.add(tube(0.62, 0.62, 0.05, 20), '#4aa0d8', { at: [0, 0.58, 0], glossy: true });
  for (const side of [-1, 1]) shape.add(tube(0.06, 0.07, 1.6, 8), '#8a5a34', { at: [side * 0.72, 1.4, 0] });
  shape.add(new THREE.ConeGeometry(1.15, 0.6, 4), '#c8583c', { at: [0, 2.4, 0], turn: [0, Math.PI / 4, 0] });
  shape.add(tube(0.14, 0.11, 0.24, 12), '#a87848', { at: [0, 1.35, 0] });
  shape.add(tube(0.015, 0.015, 0.7, 6), '#e8d8b0', { at: [0, 1.8, 0] });
  return shape.build(sceneSkin);
}

export { mix, sceneSkin };
