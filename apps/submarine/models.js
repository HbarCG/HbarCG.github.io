// 無音潜航：潜水艦・魚雷の3Dの形。画像や外部の3Dデータは使わず、寸法（data.js）から組み立てる。
// 艦首が -Z、上が +Y。1 = 1メートル。
import * as THREE from './three.module.min.js';
import { SUBS } from './data.js';
import { PAINTS } from './growth.js';

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 断面の輪を前から後ろへつないで、なめらかな面を作る。ring(t) は断面の点の並びを返す
function loft(rings, closed = true) {
  const n = rings[0].length;
  const position = [];
  const uv = [];
  const index = [];
  rings.forEach((ring, i) => ring.forEach((p, j) => { position.push(...p); uv.push(i / (rings.length - 1), j / (n - 1)); }));
  for (let i = 0; i < rings.length - 1; i += 1) for (let j = 0; j < n - 1; j += 1) {
    const a = i * n + j;
    index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  if (closed) {
    // 輪のつなぎ目の法線をそろえて、縫い目が見えないようにする
    const normal = geometry.attributes.normal;
    for (let i = 0; i < rings.length; i += 1) {
      const a = i * n;
      const b = a + n - 1;
      const v = new THREE.Vector3(normal.getX(a) + normal.getX(b), normal.getY(a) + normal.getY(b), normal.getZ(a) + normal.getZ(b)).normalize();
      normal.setXYZ(a, v.x, v.y, v.z);
      normal.setXYZ(b, v.x, v.y, v.z);
    }
  }
  return geometry;
}

// 艦首からの位置 t（0〜1）での船体の太さ（最大の太さに対する割合）
function hullProfile(shape, t) {
  const nose = { blunt: 0.10, round: 0.14, ellipse: 0.17 }[shape.bow];
  const power = { blunt: 2.9, round: 2.3, ellipse: 2 }[shape.bow];
  if (t < nose) return (1 - (1 - t / nose) ** power) ** (1 / power);
  const tail = 0.66;
  if (t < tail) return 1;
  const k = (t - tail) / (1 - tail);
  return Math.max(0.055, 1 - k ** 1.75 * 0.95);
}

// 船体の高さ（幅に対する割合）。low は、横にふくらんだ平たい艦
const highOf = (shape) => (shape.twin ? 0.7 : shape.low || 1);

function hullGeometry(spec, segments = 72, sides = 40) {
  const { shape, length, beam } = spec;
  const rings = [];
  for (let i = 0; i <= segments; i += 1) {
    // 艦首と艦尾は細かく刻む
    const s = i / segments;
    const t = s < 0.3 ? (s / 0.3) ** 2 * 0.17 : 0.17 + (s - 0.3) / 0.7 * 0.83;
    const r = Math.max(0.0005, hullProfile(shape, t)) * beam / 2;
    const flat = highOf(shape);
    let deck = shape.casing * smooth(0.02, 0.12, t) * smooth(0.93, 0.7, t);
    if (shape.hump) deck += shape.hump[2] * 2.6 * smooth(shape.hump[0] - 0.025, shape.hump[0] + 0.01, t) * smooth(shape.hump[1] + 0.12, shape.hump[1], t);   // ミサイルの筒を納めた背中のこぶ
    const ring = [];
    for (let j = 0; j <= sides; j += 1) {
      const a = (j / sides) * Math.PI * 2;
      let x = Math.sin(a);
      let y = Math.cos(a);
      if (shape.twin) { const e = 0.8; x = Math.sign(x) * Math.abs(x) ** e; y = Math.sign(y) * Math.abs(y) ** e; }
      // 上甲板（キロ型などの平らな背中）
      if (deck > 0 && y > 0.6 && Math.abs(x) < 0.8) y = Math.max(y, lerp(y, 1 + deck * 0.75, smooth(0.62, 0.86, y)));
      ring.push([x * r, y * r * flat, (t - 0.5) * length]);
    }
    rings.push(ring);
  }
  const geometry = loft(rings);
  const uv = geometry.attributes.uv;
  const position = geometry.attributes.position;
  for (let i = 0; i < uv.count; i += 1) uv.setX(i, position.getZ(i) / length + 0.5);
  return geometry;
}

// 流線形の断面をした板（舵・潜舵・セイル）。根もとから先へ span だけ伸びる
export function foil({ root, tip, span, thick, sweep = 0, flare = 0, steps = 8, sides = 22 }) {
  const rings = [];
  const outline = (chord, width, y, back, round) => {
    const ring = [];
    for (let j = 0; j <= sides; j += 1) {
      const a = (j / sides) * Math.PI * 2;
      const c = (1 - Math.cos(a)) / 2;
      const half = 2.6 * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1015 * c ** 4) * width;
      ring.push([Math.sign(Math.sin(a)) * Math.max(0, half) * round, y, (c - 0.5) * chord * lerp(1, round, 0.12) + back]);
    }
    return ring;
  };
  for (let i = 0; i <= steps; i += 1) {
    const s = i / steps;
    const spread = 1 + flare * (1 - s) ** 3 * 1.3;
    rings.push(outline(lerp(root, tip, s) * (1 + flare * (1 - s) ** 3 * 0.45), thick * spread * lerp(1, tip / root, s * 0.7), s * span, sweep * s, 1));
  }
  // 先を丸く閉じる
  for (const [up, round] of [[0.035, 0.86], [0.06, 0.55], [0.07, 0.001]]) rings.push(outline(tip * lerp(1, 0.94, 1 - round), thick * lerp(1, tip / root, 0.7), span * (1 + up * Math.min(1, thick * 6 / span)), sweep, round));
  const geometry = loft(rings);
  // loft の面の向きに合わせて裏返す
  const index = geometry.index.array;
  for (let i = 0; i < index.length; i += 3) { const k = index[i]; index[i] = index[i + 1]; index[i + 1] = k; }
  geometry.computeVertexNormals();
  return geometry;
}

export function propeller(radius, blades) {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#8d6d3c', metalness: 0.85, roughness: 0.38, side: THREE.DoubleSide });
  const hub = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.2, radius * 0.95, 18), metal);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = radius * 0.4;
  group.add(hub);
  const rings = [];
  for (let i = 0; i <= 12; i += 1) {
    const s = i / 12;
    const r = lerp(0.14, 1, s) * radius;
    const skew = s ** 1.7 * 0.85;                         // 三日月形に反った羽根（音を減らす形）
    const chord = Math.sin(Math.PI * (0.16 + s * 0.78)) * 0.62 * radius / r * 0.55;
    const twist = lerp(1.05, 0.35, s);
    const ring = [];
    for (let j = 0; j <= 6; j += 1) {
      const c = (j / 6 - 0.5) * chord;
      const a = skew + c * Math.cos(twist);
      ring.push([Math.sin(a) * r, Math.cos(a) * r, c * Math.sin(twist) * r + s * radius * 0.08]);
    }
    rings.push(ring);
  }
  const blade = loft(rings, false);
  for (let i = 0; i < blades; i += 1) {
    const mesh = new THREE.Mesh(blade, metal);
    mesh.rotation.z = (i / blades) * Math.PI * 2;
    group.add(mesh);
  }
  return group;
}

const baseColor = (spec, paintId) => PAINTS[paintId].colors[0] || `#${tone(spec)}`;

// 塗装の柄を描く。横は艦首から艦尾、縦は真上が 0 と 1、真下が 0.5
function drawPaint(c, w, h, { pattern, colors }, rand) {
  const [, mark, under] = colors;
  const belly = (color, from, soft) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    [[0, 0], [from - soft, 0], [from, 1], [1 - from, 1], [1 - from + soft, 0], [1, 0]].forEach(([at, on]) => { c.globalAlpha = 1; g.addColorStop(at, on ? color : `${color}00`); });
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  };
  c.fillStyle = mark;
  if (pattern === 'blotch') for (let i = 0; i < 90; i += 1) {
    const x = rand() * w;
    const y = rand() * h;
    for (let k = 0; k < 5; k += 1) { c.beginPath(); c.ellipse(x + (rand() - 0.5) * 90, y + (rand() - 0.5) * 34, 14 + rand() * 46, 5 + rand() * 15, rand() * 3, 0, 7); c.fill(); }
  }
  if (pattern === 'waves') for (let x = -60; x < w + 60; x += 62 + rand() * 40) {
    const thick = 12 + rand() * 20;
    const phase = rand() * 6;
    c.beginPath();
    for (let y = 0; y <= h; y += 8) c.lineTo(x + Math.sin((y / h) * 12.57 + phase) * 26, y);
    for (let y = h; y >= 0; y -= 8) c.lineTo(x + thick * (0.5 + 0.5 * Math.sin((y / h) * 12.57 + phase * 2)) + Math.sin((y / h) * 12.57 + phase) * 26, y);
    c.fill();
  }
  if (pattern === 'dazzle') for (let x = -200; x < w; x += 70 + rand() * 80) for (const side of [0, 1]) {
    const lean = (rand() - 0.5) * 420;
    const thick = 22 + rand() * 56;
    const y0 = side ? h / 2 : 0;
    c.beginPath(); c.moveTo(x, y0); c.lineTo(x + thick, y0); c.lineTo(x + thick * 0.4 + lean, y0 + h / 2); c.lineTo(x + lean, y0 + h / 2); c.fill();
  }
  if (pattern === 'aurora') for (let i = 0; i < 9; i += 1) {
    const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, `${mark}00`); g.addColorStop(0.3 + rand() * 0.2, i % 2 ? `${mark}99` : `${under}bb`); g.addColorStop(0.75, i % 2 ? `${under}aa` : `${mark}88`); g.addColorStop(1, `${under}00`);
    c.fillStyle = g;
    const y = (i / 9) * h;
    c.beginPath();
    for (let x = 0; x <= w; x += 16) c.lineTo(x, y + Math.sin(x / 170 + i) * 26);
    for (let x = w; x >= 0; x -= 16) c.lineTo(x, y + 20 + Math.sin(x / 130 + i * 2) * 34 + 22);
    c.fill();
  }
  if (pattern === 'half' || pattern === 'shark') belly(under, 0.25, 0.01);
  else if (pattern !== 'aurora') belly(under || '#62221c', 0.3, 0.02);
  if (pattern === 'shark') for (const [mid, up] of [[0.3, -1], [0.7, 1]]) {   // 口と目。up は背中の側
    const Y = (v) => (mid + up * v) * h;
    const lip = (x) => 0.05 * Math.sin((x - 0.02) * 26);          // 口の線のうねり
    c.fillStyle = '#8f1610';
    c.beginPath();
    for (let x = 0.02; x <= 0.16; x += 0.01) c.lineTo(w * x, Y(lip(x) + 0.055 * (1 - x / 0.17)));
    for (let x = 0.16; x >= 0.02; x -= 0.01) c.lineTo(w * x, Y(lip(x) - 0.055 * (1 - x / 0.17)));
    c.fill();
    c.fillStyle = '#fbfbf2';
    for (let i = 0; i < 9; i += 1) for (const jaw of [1, -1]) {
      const x = 0.022 + i * 0.014;
      const gap = 0.06 * (1 - x / 0.17);
      c.beginPath(); c.moveTo(w * x, Y(lip(x) + jaw * gap)); c.lineTo(w * (x + 0.013), Y(lip(x + 0.013) + jaw * gap)); c.lineTo(w * (x + 0.0065), Y(lip(x) + jaw * gap * 0.15)); c.fill();
    }
    c.beginPath(); c.ellipse(w * 0.125, Y(0.15), 22, 13, 0, 0, 7); c.fill();
    c.fillStyle = '#0a0a0a'; c.beginPath(); c.ellipse(w * 0.12, Y(0.15), 9, 9, 0, 0, 7); c.fill();
  }
}

// 撃沈した数を、セイルの横に白い艦の印で描く（5隻ごとに段を変え、40隻まで）
function killMarks(count) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 128;
  const c = canvas.getContext('2d');
  c.fillStyle = '#eef3ee';
  for (let i = 0; i < Math.min(40, count); i += 1) {
    const x = 6 + (i % 8) * 31;
    const y = 8 + Math.floor(i / 8) * 24;
    c.beginPath(); c.ellipse(x + 13, y + 10, 12, 4.2, 0, 0, 7); c.fill();
    c.fillRect(x + 9, y + 1, 7, 7);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// 船体の模様：吸音タイルの継ぎ目・ハッチ・水あか・塗り分け
// 水中では暗く沈んで見えるので、塗料の色を実物より少し明るくする
const tone = (spec) => new THREE.Color(spec.shape.color).multiplyScalar(2.6).getHexString();
// 模様は1枚が大きい。使っている艦の数を数えておき、だれも使わなくなった古いものから捨てる（ためこむと、スマホのブラウザが落ちる）
const skins = new Map();
const IDLE = 2;                  // 使っていなくても、とっておく枚数
let fine = 1;                    // 模様の細かさ（1 で 2048×512）
export const setFine = (value) => { fine = value; };
function useSkin(type, paintId, size) {
  const key = `${type}/${paintId}/${size}`;
  const skin = skins.get(key) || hullSkin(type, paintId, size);
  skins.delete(key);
  skins.set(key, skin);          // 新しく使ったものを、うしろへ
  skin.users += 1;
  return skin;
}
function leaveSkin(skin) {
  skin.users -= 1;
  const idle = [...skins].filter(([, one]) => one.users <= 0);
  for (const [key, one] of idle.slice(0, Math.max(0, idle.length - IDLE))) { one.map.dispose(); one.bumpMap.dispose(); skins.delete(key); }
}
export const skinCount = () => skins.size;
function hullSkin(type, paintId, size) {
  const spec = SUBS[type];
  const w = 2048;
  const h = 512;
  const paint = document.createElement('canvas');
  paint.width = w * size; paint.height = h * size;
  const bump = document.createElement('canvas');
  bump.width = w * size; bump.height = h * size;
  const c = paint.getContext('2d');
  const b = bump.getContext('2d');
  c.scale(size, size); b.scale(size, size);
  c.fillStyle = baseColor(spec, paintId);
  c.fillRect(0, 0, w, h);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, w, h);
  let s = 7;
  const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  drawPaint(c, w, h, PAINTS[paintId], rand);
  // タイル1枚ごとに、わずかに色と高さを変える
  const tw = w / (spec.length / 1.6);
  const th = h / 36;
  for (let x = 0; x < w; x += tw) for (let y = 0; y < h; y += th) {
    const k = rand();
    c.fillStyle = k > 0.5 ? `rgba(200, 220, 225, ${(k - 0.5) * 0.07})` : `rgba(0, 0, 0, ${(0.5 - k) * 0.3})`;
    c.fillRect(x, y, tw, th);
    const g = Math.round(128 + (rand() - 0.5) * 34 - (rand() > 0.992 ? 46 : 0));
    b.fillStyle = `rgb(${g},${g},${g})`;
    b.fillRect(x, y, tw, th);
  }
  c.strokeStyle = 'rgba(0, 0, 0, .33)';
  b.strokeStyle = '#4c4c4c';
  c.lineWidth = 1; b.lineWidth = 1.4;
  for (const g of [c, b]) {
    g.beginPath();
    for (let x = 0; x < w; x += tw) { g.moveTo(x, 0); g.lineTo(x, h); }
    for (let y = 0; y < h; y += th) { g.moveTo(0, y); g.lineTo(w, y); }
    g.stroke();
  }
  // 水の流れに沿った汚れ
  for (let i = 0; i < 260; i += 1) {
    c.fillStyle = rand() > 0.45 ? `rgba(150, 165, 150, ${rand() * 0.05})` : `rgba(0, 0, 0, ${rand() * 0.16})`;
    c.fillRect(rand() * w, rand() * h, 60 + rand() * 420, 1 + rand() * 5);
  }
  // 脱出ハッチと、艦首・艦尾の喫水標
  c.strokeStyle = 'rgba(214, 220, 214, .5)';
  c.lineWidth = 2;
  for (const at of [0.2, 0.55, 0.68]) for (const y of [0, h]) { c.beginPath(); c.ellipse(at * w, y, w / spec.length * 1.1, h * 0.032, 0, 0, 7); c.stroke(); }
  c.fillStyle = 'rgba(222, 226, 220, .72)';
  for (const at of [0.075, 0.8]) for (const side of [0.18, 0.82]) for (let i = 0; i < 9; i += 1) c.fillRect(at * w, (side + (side < 0.5 ? 1 : -1) * i * 0.014) * h, w / spec.length * 0.5, 3);
  // ミサイルのふた。[はじめ, おわり, 何組] を背中の左右に並べる（'side' は、ふくらんだ両わき）
  if (spec.shape.hatch) {
    const [from, to, n, side] = spec.shape.hatch;
    const gap = (to - from) / n;
    const long = Math.min(gap * w * 0.4, (spec.beam * 0.13 * w) / spec.length);
    const off = side ? 0.13 : spec.shape.twin ? 0.035 : 0.05;
    c.lineWidth = 2.5; b.lineWidth = 4;
    for (let i = 0; i < n; i += 1) for (const y of [off, 1 - off]) for (const g of [c, b]) {
      g.strokeStyle = g === c ? 'rgba(190, 205, 205, .55)' : '#3a3a3a';
      g.fillStyle = g === c ? 'rgba(0, 0, 0, .28)' : '#9a9a9a';
      g.beginPath(); g.ellipse((from + (i + 0.5) * gap) * w, y * h, long, h * 0.036, 0, 0, 7); g.fill(); g.stroke();
    }
  }
  // 側面のソナー（わずかに出っぱる板）
  for (const y of [0.24, 0.72]) { b.fillStyle = '#a6a6a6'; b.fillRect(w * 0.2, y * h, w * 0.4, h * 0.035); }
  const make = (canvas, color) => {
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    if (color) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
  return { map: make(paint, true), bumpMap: make(bump, false), users: 0 };
}

// tune(material) は、水中の光を足すために view.js から渡される
// look は { paint 塗装, kills 撃沈した数, fine 模様の細かさ }
export function makeSub(type, tune = (m) => m, look = {}) {
  const paintId = PAINTS[look.paint] ? look.paint : 'black';
  const spec = SUBS[type];
  const { shape, length: L, beam: B } = spec;
  const group = new THREE.Group();
  const skin = useSkin(type, paintId, look.fine || fine);
  const shine = paintId === 'gold' ? { roughness: 0.3, metalness: 0.75 } : { roughness: 0.6, metalness: 0.15 };
  const hullPaint = tune(new THREE.MeshStandardMaterial({ map: skin.map, bumpMap: skin.bumpMap, bumpScale: 1.2, ...shine }));
  const paint = tune(new THREE.MeshStandardMaterial({ color: baseColor(spec, paintId), ...shine }));
  const dark = tune(new THREE.MeshStandardMaterial({ color: '#07090a', roughness: 0.8 }));
  const steel = tune(new THREE.MeshStandardMaterial({ color: '#4b5356', roughness: 0.45, metalness: 0.6 }));
  const add = (geometry, material, parent = group) => { const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; };

  add(hullGeometry(spec), hullPaint).name = 'hull';
  const high = highOf(shape);
  const top = (B / 2) * high * (1 + shape.casing * 0.75);

  // セイル（艦橋）
  const sailLen = L * shape.sailLen;
  const sailH = B * shape.sailH * (shape.twin ? 0.75 : 1);
  const sailZ = (shape.sail - 0.5) * L;
  const wide = shape.twin ? B * 0.2 : Math.max(1.6, B * 0.17);
  const sail = add(foil({ root: sailLen, tip: sailLen * (shape.blended ? 0.72 : 0.94), span: sailH + B * 0.08, thick: wide, sweep: sailLen * (shape.blended ? 0.02 : 0.01), flare: shape.blended || (shape.fillet ? 0.28 : 0.05), steps: 12, sides: 36 }), paint);
  sail.position.set(0, top - B * 0.08, sailZ);
  if (shape.twin) { const step = add(foil({ root: sailLen * 1.7, tip: sailLen * 1.35, span: sailH * 0.35 + B * 0.05, thick: B * 0.36, flare: 0.3, steps: 6, sides: 30 }), paint); step.position.set(0, top - B * 0.07, sailZ + sailLen * 0.12); }
  // 潜望鏡などのマスト（潜っているあいだは、先だけ見える）
  for (const [k, r, up] of [[-0.18, 0.22, 0.5], [-0.05, 0.3, 0.35], [0.06, 0.2, 0.65], [0.16, 0.34, 0.25]]) {
    const mast = add(new THREE.CylinderGeometry(r, r, 1.6 + up, 10), steel);
    mast.position.set(k > 0 ? 0.3 : -0.25, top + sailH - 0.3 + up / 2, sailZ + k * sailLen * 0.8);
  }
  for (const side of [-1, 1]) {   // 艦橋の窓
    const glass = add(new THREE.BoxGeometry(0.12, 0.45, sailLen * 0.05), dark);
    glass.position.set(side * wide * 0.27, top + sailH * 0.8, sailZ - sailLen * 0.28);
  }

  if (look.kills) {
    const badge = tune(new THREE.MeshStandardMaterial({ map: killMarks(look.kills), transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
    for (const side of [-1, 1]) {
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(sailLen * 0.6, sailLen * 0.3), badge);
      plate.rotation.y = side * Math.PI / 2;
      plate.position.set(side * (wide * 0.27 + 0.12), top + sailH * 0.5, sailZ - sailLen * 0.08);
      group.add(plate);
    }
  }

  // 潜舵
  const plane = (root, span) => foil({ root, tip: root * 0.72, span, thick: root * 0.17, sweep: root * 0.1, steps: 3, sides: 16 });
  const at = { sail: [shape.sail - 0.012, top + sailH * 0.45, wide * 0.3, B * 0.42], bow: [0.13, B * 0.14 * high, B * 0.42, B * 0.36], hull: [shape.twin ? 0.1 : 0.17, B * 0.22 * high, B * 0.4, B * 0.36] }[shape.planes];
  const bowPlanes = [];
  for (const side of [-1, 1]) {
    const wing = add(plane(Math.min(L * 0.04, B * 0.42), at[3]), paint);
    wing.position.set(side * at[2], at[1], (at[0] - 0.5) * L);
    wing.rotation.z = -side * Math.PI / 2;
    bowPlanes.push(wing);
  }

  // 艦尾の舵
  const sternZ = (0.925 - 0.5) * L;
  const finSpan = B * (shape.twin ? 0.42 : 0.56);
  const finRoot = Math.min(L * 0.065, B * 0.62);
  const turns = { cross: [0, 0.5, 1, 1.5], x: [0.25, 0.75, 1.25, 1.75], six: [0, 0.5, 1.5, 1, 0.68, 1.32] }[shape.tail];
  const rudders = [];
  turns.forEach((turn) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, 0, sternZ);
    pivot.rotation.z = turn * Math.PI;
    group.add(pivot);
    const fin = add(foil({ root: finRoot, tip: finRoot * 0.68, span: finSpan, thick: finRoot * 0.15, sweep: finRoot * 0.12, steps: 4, sides: 18 }), paint, pivot);
    fin.position.y = B * 0.13;
    if (turn === 0 || turn === 1) rudders.push(fin);
    // アクラ級の、曳航ソナーを収めた縦舵の上のふくらみ
    if (shape.pod && turn === 0) {
      const pod = add(new THREE.CapsuleGeometry(B * 0.075, B * 0.5, 6, 16), paint, pivot);
      pod.rotation.x = Math.PI / 2;
      pod.position.y = finSpan + B * 0.17;
    }
  });

  // 推進器
  const screws = [];
  const addScrew = (x, z, r) => {
    if (shape.prop) {
      const screw = propeller(r, shape.prop);
      screw.position.set(x, 0, z);
      group.add(screw);
      screws.push(screw);
    } else {
      // ポンプジェット（筒の中で羽根が回る）
      const duct = add(new THREE.CylinderGeometry(r * 0.95, r * 0.72, r * 1.5, 40, 1, true), paint);
      duct.material = paint.clone();
      duct.material.side = THREE.DoubleSide;
      tune(duct.material);
      duct.rotation.x = -Math.PI / 2;
      duct.position.set(x, 0, z + r * 0.1);
      const screw = propeller(r * 0.82, 11);
      screw.position.set(x, 0, z);
      group.add(screw);
      screws.push(screw);
    }
  };
  if (shape.twin || shape.shafts) {   // 推進器が左右に2つ、またはまんなかにも1つある艦
    for (const side of [-1, 1]) {
      const shaft = add(new THREE.CylinderGeometry(B * 0.035, B * 0.09, L * 0.13, 20), paint);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.set(side * B * 0.2, 0, 0.42 * L);
      addScrew(side * B * 0.2, 0.488 * L, B * 0.12);
    }
    if (shape.shafts === 3) addScrew(0, L * 0.503, B * 0.14);
  } else addScrew(0, L * 0.503, B * (shape.prop ? 0.29 : 0.27));

  group.userData = { screws, rudders, bowPlanes, type, skin };
  return group;
}

// 推定した位置に出す「影」。線だけの船体で、本物の姿ではないことを示す
const ghosts = new Map();
export function makeGhost(type) {
  if (!ghosts.has(type)) ghosts.set(type, new THREE.WireframeGeometry(hullGeometry(SUBS[type], 26, 12)));
  return new THREE.LineSegments(ghosts.get(type), new THREE.LineBasicMaterial({ color: '#ff5a48', transparent: true, opacity: 0.4, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
}

export function makeTorpedo(kind, tune = (m) => m) {
  const group = new THREE.Group();
  const body = tune(new THREE.MeshStandardMaterial({ color: kind === 'shkval' ? '#6d7467' : '#2f5148', roughness: 0.4, metalness: 0.4 }));
  const tip = tune(new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.5 }));
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 5, 18), body);
  tube.rotation.x = Math.PI / 2;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 10), tip);
  nose.position.z = -2.5;
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.12, 1.1, 18), body);
  tail.rotation.x = -Math.PI / 2;
  tail.position.z = 3;
  group.add(tube, nose, tail);
  for (let i = 0; i < 4; i += 1) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.45), body);
    fin.position.set(Math.sin(i * Math.PI / 2) * 0.32, Math.cos(i * Math.PI / 2) * 0.32, 3);
    fin.rotation.z = -i * Math.PI / 2;
    group.add(fin);
  }
  if (kind === 'drop') group.scale.set(1.7, 1.7, 1.2); else group.scale.setScalar(2.4);   // 実寸では小さすぎて見えないので、大きく描く
  return group;
}

// 使い終わった形を片づける。艦の模様は、使っている数を減らす
export function dispose(object) {
  object.traverse((one) => {
    if (one.userData.skin) { leaveSkin(one.userData.skin); one.userData.skin = null; }
    if (one.isInstancedMesh) one.dispose();
    if (one.geometry && !one.isLineSegments) one.geometry.dispose();
    if (one.material) one.material.dispose();
  });
}
