// 残光航路：船・港・人工惑星の3Dの形。画像や外部の3Dデータは使わず、箱と筒を組み合わせて作る。
// 向きは、船首が -Z、上が +Y。
import * as THREE from './three.module.min.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
// いつも同じ並びになる乱数（形が、見るたびに変わらないように）
export function seeded(seed) {
  let a = seed * 1013 + 7;
  return () => { a = (a * 16807) % 2147483647; return (a & 0xfffffff) / 0xfffffff; };
}

// ─────────────────────────────── 材質

// 外板の継ぎ目・汚れ・窓の灯りを、形の座標から計算して描く
function hullMaterial(panel, windows = 0, options = {}) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.42, ...options });
  material.userData.lit = { value: windows };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lit = material.userData.lit;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vFace = normal;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform float lit; varying vec3 vAt; varying vec3 vFace;
      float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n21(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      float wear = 0.0; vec3 lamp = vec3(0.0);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 way = abs(vFace);
      vec2 uvp = (way.x > 0.58 ? vAt.zy : way.y > 0.58 ? vAt.xz : vAt.xy) * ${panel.toFixed(4)};
      vec2 cell = uvp * vec2(1.0, 1.7); cell.x += step(1.0, mod(cell.y, 2.0)) * 0.5;
      vec2 wide = fwidth(cell); float far = clamp(1.0 - max(wide.x, wide.y) * 1.4, 0.0, 1.0);
      vec2 f = fract(cell); vec2 edge = smoothstep(vec2(0.0), vec2(0.035) + wide, f) * smoothstep(vec2(0.0), vec2(0.035) + wide, 1.0 - f);
      float seam = mix(1.0, edge.x * edge.y, far * 0.55);
      float tone = h21(floor(cell));
      wear = n21(uvp * 2.3 + 7.0) * 0.6 + n21(uvp * 9.0) * 0.4;
      diffuseColor.rgb *= seam * mix(1.0, 0.84 + tone * 0.26, far) * mix(0.72, 1.1, wear);
      if (lit > 0.0) {
        vec2 w = uvp * vec2(9.0, 7.0); vec2 wi = floor(w), wf = fract(w); vec2 ww = fwidth(w);
        float show = clamp(1.3 - max(ww.x, ww.y), 0.0, 1.0);
        float open = step(1.0 - lit * (0.35 + n21(wi * 0.13) * 1.1), h21(wi + 3.0)) * step(way.y, 0.8);
        float box = smoothstep(0.18, 0.3, wf.x) * smoothstep(0.18, 0.3, 1.0 - wf.x) * smoothstep(0.3, 0.4, wf.y) * smoothstep(0.3, 0.4, 1.0 - wf.y);
        lamp = mix(vec3(1.0, 0.72, 0.38), vec3(0.8, 0.92, 1.0), step(0.8, h21(wi + 9.0))) * open * mix(0.12, box, show) * 1.5;
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (0.5 - wear) * 0.5, 0.2, 1.0);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lamp;');
  };
  material.customProgramCacheKey = () => `hull${panel}`;
  return material;
}
const MATERIAL = {
  small: hullMaterial(0.42),
  large: hullMaterial(0.045, 0.1),
  giant: hullMaterial(0.02, 0.12),
  rock: hullMaterial(0.0001, 0, { roughness: 0.95, metalness: 0.05 }),
};
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true });

// ─────────────────────────────── 部品を組み立てる道具

class Kit {
  constructor() { this.solid = []; this.glow = []; this.engines = []; this.guns = []; this.turrets = []; }

  put(geometry, color, { at = [0, 0, 0], rot = [0, 0, 0], glow = 0 } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.applyMatrix4(new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(1, 1, 1)));
    const tint = new THREE.Color(color).multiplyScalar(glow || 1);
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) tint.toArray(colors, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    (glow ? this.glow : this.solid).push(g);
    return this;
  }

  // 箱。nose と tail で前後の面を縮め、shift で前の面をずらすと、くさび形や流線形になる
  box(w, h, d, color, at, { nose = [1, 1], tail = [1, 1], shift = [0, 0], back = [0, 0], ...rest } = {}) {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i += 1) {
      const front = p.getZ(i) < 0;
      const [sx, sy] = front ? nose : tail;
      const [mx, my] = front ? shift : back;
      p.setXY(i, p.getX(i) * sx + mx, p.getY(i) * sy + my);
    }
    g.computeVertexNormals();
    return this.put(g, color, { at, ...rest });
  }

  // 筒。front・back は前後の半径で、z方向に伸びる
  tube(front, back, length, color, at, { sides = 10, open = false, axis = 'z', ...rest } = {}) {
    const g = new THREE.CylinderGeometry(front, back, length, sides, 1, open).toNonIndexed();
    if (axis === 'z') g.rotateX(-Math.PI / 2);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    g.computeVertexNormals();
    return this.put(g, color, { at, ...rest });
  }
  ball(r, color, at, { detail = 1, squash = [1, 1, 1], ...rest } = {}) { return this.put(new THREE.IcosahedronGeometry(r, detail).scale(...squash), color, { at, ...rest }); }
  ring(r, thick, color, at, { sides = 24, arc = TAU, tube = 6, ...rest } = {}) { return this.put(new THREE.TorusGeometry(r, thick, tube, sides, arc), color, { at, ...rest }); }

  // 噴射口。あとで炎と尾をつける場所を覚えておく
  nozzle(r, at, color = '#ffb070') {
    this.tube(r * 0.85, r * 1.12, r * 1.5, '#2c2b2d', at, { open: false });
    this.tube(r * 0.72, r * 0.72, 0.06, color, [at[0], at[1], at[2] + r * 0.76], { glow: 1.6 });
    this.engines.push({ at: [at[0], at[1], at[2] + r * 0.8], r, color });
    return this;
  }
  gun(at, length = 2.4, color = '#3c3d42') {
    this.tube(0.13, 0.2, length, color, at, { sides: 6 });
    this.guns.push([at[0], at[1], at[2] - length / 2]);
    return this;
  }
  both(fn) { fn(1); fn(-1); return this; }
  // こまごました突起を散らして、使いこんだ感じを出す
  greeble(n, area, size, colors, seed) {
    const r = seeded(seed);
    for (let i = 0; i < n; i += 1) {
      const [cx, cy, cz, w, h, d] = area;
      const s = size * (0.4 + r() * 0.9);
      this.box(s * (0.5 + r()), s * 0.5, s * (0.6 + r() * 1.4), colors[Math.floor(r() * colors.length)], [cx + (r() - 0.5) * w, cy + (r() - 0.5) * h, cz + (r() - 0.5) * d]);
    }
    return this;
  }
  finish(material) {
    return { solid: merge(this.solid), glow: this.glow.length ? merge(this.glow) : null, material, engines: this.engines, guns: this.guns, turrets: this.turrets };
  }
}
function merge(list) {
  const total = list.reduce((sum, g) => sum + g.attributes.position.count, 0);
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const data = new Float32Array(total * 3);
    let at = 0;
    for (const g of list) { data.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(data, 3));
  }
  list.forEach((g) => g.dispose());
  out.computeBoundingSphere();
  return out;
}

// ─────────────────────────────── 船

const BONE = '#d8d1c2', SOOT = '#26272c', STEEL = '#7d838a', RUST = '#a4502c', OCHRE = '#c8923c', NAVY = '#2c3c56', WHITE = '#eceae4';
const GLASS = '#ffdf9c';

const SHIPS = {
  // カササギ：白と黒に塗り分けた、尾の長い貨客船。前へ突き出た短い翼に、機関を2つ提げる
  kasasagi(k) {
    k.box(3, 2.5, 8, SOOT, [0, 0.2, -2], { nose: [0.5, 0.5], shift: [0, -0.35] });
    k.box(3.05, 1.3, 5.6, BONE, [0, -0.85, -1.4], { nose: [0.7, 0.6], shift: [0, 0.2] });
    k.box(1.7, 1, 2.3, '#1b2733', [0, 1.35, -3.1], { nose: [0.6, 0.35], shift: [0, -0.45] });
    k.box(1.3, 0.14, 1.2, GLASS, [0, 1.42, -3.95], { glow: 0.55, rot: [0.36, 0, 0] });
    k.box(2.4, 2, 4.4, BONE, [0, 0.25, 3.8], { tail: [0.55, 0.6] });
    k.box(0.9, 0.8, 5.6, SOOT, [0, 0.5, 7.6], { tail: [0.3, 0.45] });
    k.box(0.26, 2.6, 2.1, BONE, [0, 1.8, 9.2], { nose: [1, 0.35], shift: [0, -0.7] });
    k.box(0.28, 0.6, 2.1, RUST, [0, 2.9, 9.4]);
    k.box(2.3, 1.5, 4.8, STEEL, [0, -1.9, 0.9], { nose: [0.8, 0.7] });
    for (const z of [-0.7, 0.9, 2.5]) k.box(2.5, 1.62, 0.3, SOOT, [0, -1.9, z]);
    k.both((s) => {
      k.box(5.2, 0.42, 2.8, BONE, [s * 3.6, 0.1, 0.6], { rot: [0, s * 0.32, s * -0.1] });
      k.box(1.5, 0.48, 2.9, RUST, [s * 4.9, 0.02, 0.1], { rot: [0, s * 0.32, s * -0.1] });
      k.tube(0.85, 1.05, 5, SOOT, [s * 5.9, -0.2, 0.2]);
      k.tube(0.5, 0.95, 1.2, BONE, [s * 5.9, -0.2, -2.8]);
      k.tube(1.12, 1.12, 0.7, OCHRE, [s * 5.9, -0.2, -0.8]);
      k.nozzle(0.8, [s * 5.9, -0.2, 3.1]);
      k.gun([s * 1.9, -0.5, -4.2], 3.2);
    });
    k.greeble(16, [0, 1.35, 1.4, 2, 0.3, 4], 0.55, [STEEL, SOOT, BONE], 5);
    k.tube(0.05, 0.05, 2.6, STEEL, [0.9, 2.5, 0.4], { axis: 'y', sides: 4 });
  },
  // ハヤテ：大きな輪の機関を、細い胴がつらぬく
  hayate(k) {
    k.box(1.5, 1.4, 10, '#b8472c', [0, 0, -1.6], { nose: [0.16, 0.22], tail: [0.9, 0.9], shift: [0, -0.25] });
    k.box(1.56, 0.34, 7, BONE, [0, -0.35, -0.7], { nose: [0.5, 0.8] });
    k.box(0.95, 0.75, 2.2, '#1b2733', [0, 0.72, -1.4], { nose: [0.5, 0.2], shift: [0, -0.3] });
    k.box(0.7, 0.1, 1, GLASS, [0, 0.85, -2], { glow: 0.5, rot: [0.3, 0, 0] });
    k.ring(3.1, 0.52, SOOT, [0, 0, 2.6], { tube: 8, sides: 28 });
    k.ring(3.1, 0.3, BONE, [0, 0, 2.05], { tube: 6, sides: 28 });
    for (let i = 0; i < 4; i += 1) { const a = (i + 0.5) * TAU / 4; k.box(2.6, 0.3, 1.6, STEEL, [Math.cos(a) * 1.7, Math.sin(a) * 1.7, 2.6], { rot: [0, 0, a] }); }
    for (let i = 0; i < 4; i += 1) { const a = i * TAU / 4; k.nozzle(0.5, [Math.cos(a) * 3.1, Math.sin(a) * 3.1, 3.3], '#ffd09a'); }
    k.both((s) => { k.box(2.4, 0.16, 1.1, BONE, [s * 1.3, -0.1, -4.2], { rot: [0, s * -0.5, 0] }); k.gun([s * 0.9, -0.45, -3.4], 3.4); });
  },
  // オオヅノ：背骨に荷箱を並べ、前に2本の角（荷役の腕）を出す
  oozuno(k) {
    k.box(2.4, 2.2, 20, SOOT, [0, 0, 1]);
    k.box(6, 4, 5, OCHRE, [0, 1, -9.5], { nose: [0.65, 0.5], shift: [0, -0.6] });
    k.box(4, 1.2, 0.5, GLASS, [0, 1.9, -11.5], { glow: 0.5, rot: [0.55, 0, 0] });
    k.box(6.1, 0.5, 5.1, SOOT, [0, -0.6, -9.4], { nose: [0.7, 1] });
    const r = seeded(4); const boxes = [RUST, '#5d6f63', BONE, NAVY, OCHRE, '#8c8478'];
    for (let i = 0; i < 4; i += 1) for (const s of [1, -1]) for (const y of [1.5, -1.5]) k.box(3.2, 2.7, 3.7, boxes[Math.floor(r() * boxes.length)], [s * 2.9, y, -4.6 + i * 4]);
    k.box(7, 5.4, 3.6, STEEL, [0, 0, 11.6], { tail: [0.8, 0.8] });
    k.both((s) => {
      k.box(0.9, 1.1, 8, OCHRE, [s * 3.4, -0.9, -14], { nose: [0.4, 0.5], shift: [s * -1.3, 0] });
      k.box(1, 1.2, 1.4, SOOT, [s * 3.3, -0.9, -11.6]);
      k.nozzle(1.25, [s * 2.2, 1.1, 13.8]); k.nozzle(1.25, [s * 2.2, -1.3, 13.8]);
      k.gun([s * 1.8, -1.4, -12.2], 3);
    });
    k.tube(0.9, 1.1, 0.9, STEEL, [0, 3.1, 10.6], { axis: 'y' }); k.turrets.push([0, 4, 10.6]);
    k.greeble(22, [0, 2.9, 11.6, 6, 0.4, 3], 0.9, [STEEL, SOOT, OCHRE], 9);
  },
  // ヤマアラシ：ずんぐりした胴から、針のような砲身が並ぶ
  yamaarashi(k) {
    k.box(6.4, 3.6, 9, '#55604f', [0, 0, 0.4], { nose: [0.5, 0.45], tail: [0.8, 0.8], shift: [0, -0.5] });
    k.box(5, 1.3, 6.4, '#3a4238', [0, 2, 1.4], { nose: [0.6, 0.3], shift: [0, -0.4], tail: [0.8, 0.7] });
    k.box(1.9, 0.7, 1.3, GLASS, [0, 1.35, -2.8], { glow: 0.42, rot: [0.5, 0, 0] });
    for (let i = 0; i < 7; i += 1) { const a = (i / 6 - 0.5) * 2; k.tube(0.06, 0.16, 5, BONE, [a * 2.4, 3.4 - Math.abs(a) * 0.8, 3.8], { rot: [-0.75, a * 0.35, 0], sides: 5 }); }
    k.both((s) => {
      k.box(3.4, 2.2, 6.2, '#6b755f', [s * 4.3, -0.5, 1.2], { nose: [0.5, 0.5], tail: [0.85, 0.85] });
      k.box(3.5, 0.5, 2, OCHRE, [s * 4.3, -0.5, 0.4]);
      k.gun([s * 3.4, -0.6, -4.4], 5.2); k.gun([s * 5, -0.6, -3.6], 5.2);
      k.nozzle(1.1, [s * 4.3, -0.5, 4.8]);
    });
    k.nozzle(0.9, [0, 0.1, 5.3]);
    k.greeble(20, [0, 2.6, 2.4, 3.6, 0.3, 4], 0.7, ['#3a4238', STEEL, '#55604f'], 12);
  },
  // シラサギ：首の長い白い機体。垂れた薄い翼
  shirasagi(k) {
    k.box(1.2, 1.1, 7.6, WHITE, [0, 0.1, -5.2], { nose: [0.12, 0.2], shift: [0, -0.3] });
    k.box(2.4, 1.7, 6, WHITE, [0, 0.1, 1.4], { nose: [0.5, 0.65], tail: [0.7, 0.7] });
    k.box(0.8, 0.5, 2.6, '#1d2836', [0, 0.78, -2.4], { nose: [0.4, 0.2], shift: [0, -0.2] });
    k.box(0.5, 0.1, 1.1, '#bfe6ff', [0, 0.95, -2.7], { glow: 0.7, rot: [0.14, 0, 0] });
    k.both((s) => {
      k.box(7, 0.2, 3, WHITE, [s * 4.1, -0.5, 2.2], { rot: [0, s * -0.42, s * -0.2] });
      k.box(1.4, 0.24, 2.4, '#3a5f95', [s * 6.7, -1.05, 3.4], { rot: [0, s * -0.42, s * -0.2] });
      k.box(0.16, 2.2, 2.2, WHITE, [s * 1.1, 1.3, 4], { nose: [1, 0.3], shift: [0, -0.6], rot: [0, 0, s * -0.35] });
      k.nozzle(0.62, [s * 0.95, 0.1, 4.7], '#a8dcff');
      k.gun([s * 2.6, -0.5, -0.6], 3.4, '#8b93a0'); k.gun([s * 4.4, -0.9, 0.4], 3, '#8b93a0');
    });
  },
  // クロガネ：揺籃で組む護衛艦
  kurogane(k) {
    k.box(6.4, 5, 30, '#3a3d44', [0, 0, 0], { nose: [0.35, 0.4], tail: [0.9, 0.9], shift: [0, -0.8] });
    k.box(6.8, 1.1, 24, RUST, [0, -0.9, 1], { nose: [0.5, 1] });
    k.box(4.4, 2.6, 11, '#50545d', [0, 3.3, 4.6], { nose: [0.6, 0.5], shift: [0, -0.5] });
    k.box(3.2, 2.1, 4.2, BONE, [0, 5.3, 6.4], { nose: [0.7, 0.5], shift: [0, -0.5] });
    k.box(2.6, 0.5, 0.4, GLASS, [0, 5.7, 4.4], { glow: 0.7 });
    k.tube(0.08, 0.08, 5, STEEL, [0, 8.4, 7.2], { axis: 'y', sides: 4 });
    k.both((s) => {
      k.box(3.2, 3.2, 13, '#4a4e57', [s * 5, -0.3, 6], { nose: [0.5, 0.4], tail: [0.9, 0.9] });
      k.box(0.3, 2.3, 7, OCHRE, [s * 6.65, -0.3, 6.6]);
      k.nozzle(1.5, [s * 5, -0.3, 13.2]); k.nozzle(1.3, [s * 1.8, 0.2, 15.6]);
      k.gun([s * 2.4, -0.6, -12.4], 5); k.gun([s * 3.3, -0.9, -9], 5);
    });
    for (const [x, y, z] of [[0, 2.9, -6.4], [0, -3.2, -3], [3.6, 2.4, 3], [-3.6, 2.4, 3]]) { k.tube(1, 1.3, 1, STEEL, [x, y, z], { axis: 'y' }); k.turrets.push([x, y + Math.sign(y), z]); }
    k.greeble(46, [0, 2.7, 1, 5, 0.5, 20], 0.9, ['#50545d', STEEL, '#2c2e34'], 21);
  },

  // ── 海賊
  scrap(k) {
    k.box(2.4, 2, 6, '#8a6a48', [0, 0, 0], { nose: [0.5, 0.6], shift: [0.3, 0] });
    k.box(1.2, 0.8, 1.5, GLASS, [0.3, 0.9, -1.2], { glow: 0.35 });
    k.box(4, 0.4, 2.6, '#6d4029', [-2.9, -0.2, 0.6], { rot: [0, 0.2, 0.2] });
    k.tube(0.9, 1.1, 4, '#4c4f50', [2.5, 0, 0.8]); k.nozzle(0.8, [2.5, 0, 3.2]); k.nozzle(0.5, [-0.8, 0.2, 3.3]);
    k.gun([-3.6, -0.5, -1.4], 3); k.gun([1, -0.9, -3], 2.4);
    k.greeble(14, [0, 0.9, 1.2, 2.4, 0.5, 3], 0.7, ['#8a6a48', '#4c4f50', RUST], 31);
  },
  saw(k) {
    k.box(1.7, 1.3, 8, '#5a2b25', [0, 0, -0.4], { nose: [0.3, 0.4], tail: [0.8, 0.8] });
    k.box(0.8, 0.4, 1.4, '#ffb26b', [0, 0.7, -1.6], { glow: 0.5, rot: [0.2, 0, 0] });
    k.both((s) => {
      k.box(3.6, 0.3, 4, '#3b3335', [s * 2.4, 0.2, 1.2], { rot: [0, s * 0.2, s * 0.35] });
      for (let i = 0; i < 4; i += 1) k.box(0.9, 0.24, 0.9, BONE, [s * (1.5 + i * 0.9), 0.1 + i * 0.33, -1 + i * 0.32], { nose: [0.1, 1], rot: [0, 0, s * 0.35] });
      k.nozzle(0.6, [s * 1.1, 0, 3.6], '#ff8a5a'); k.gun([s * 1.1, -0.5, -2.6], 3);
    });
  },
  brute(k) {
    k.box(5, 4, 11, '#5b4a3d', [0, 0, 0], { nose: [0.7, 0.55], tail: [0.85, 0.8] });
    k.box(5.4, 1.1, 7, '#8c2f22', [0, 0.4, 0.4], { nose: [0.8, 1] });
    k.box(2.4, 1.4, 2.6, '#33302f', [1, 2.5, 1.4]); k.box(1.9, 0.4, 0.3, GLASS, [1, 2.7, 0], { glow: 0.5 });
    k.tube(0.34, 0.5, 8, '#2b2b2e', [-1.5, 2.4, -3]);
    k.both((s) => {
      k.box(2.2, 3, 6.4, '#4b4038', [s * 3.9, -0.5, 1.4], { nose: [0.6, 0.6] });
      k.nozzle(1.1, [s * 3.9, -0.5, 5.1], '#ff8a5a'); k.nozzle(1, [s * 1.2, 0, 6], '#ff8a5a');
      k.gun([s * 3.6, -1.2, -3.6], 4);
    });
    k.greeble(26, [0, 2, 1.6, 4.4, 0.6, 7], 0.9, ['#5b4a3d', '#33302f', RUST], 41);
  },
  // ── 総督府
  drone(k) {
    k.ball(1.6, '#8d98a8', [0, 0, 0], { squash: [1, 1, 1.1] });
    k.ball(0.55, '#8ce0ff', [0, 0.1, -1.5], { glow: 1.3 });
    for (let i = 0; i < 3; i += 1) { const a = (i / 3) * TAU + Math.PI / 2; k.box(0.24, 2.6, 1.7, '#56606f', [Math.cos(a) * 2.1, Math.sin(a) * 2.1, 0.5], { rot: [0, 0, a - Math.PI / 2], nose: [1, 0.5] }); }
    k.nozzle(0.55, [0, 0, 1.9], '#8ce0ff'); k.gun([0, -0.9, -1.6], 1.6);
  },
  guard(k) {
    k.box(1.2, 5.6, 5, '#dfe3ea', [0, 0, 0.6], { nose: [0.5, 0.35], tail: [0.8, 0.85] });
    k.box(1.3, 0.9, 7, NAVY, [0, 0, -0.7], { nose: [0.35, 0.4] });
    k.box(0.9, 0.5, 1.4, '#bfe6ff', [0, 0.45, -2], { glow: 0.6, rot: [0.2, 0, 0] });
    k.box(1.32, 0.3, 5.1, '#c9a24a', [0, 1.5, 0.6], { nose: [0.5, 1] }); k.box(1.32, 0.3, 5.1, '#c9a24a', [0, -1.5, 0.6], { nose: [0.5, 1] });
    k.both((s) => { k.box(2.3, 0.2, 2, '#aeb8c6', [s * 1.5, 0, 1.6], { nose: [1, 1], rot: [0, s * -0.3, 0] }); k.gun([s * 1.3, 0, -2], 3.2, '#56606f'); k.nozzle(0.5, [0, s * 1.3, 3.4], '#8ce0ff'); });
  },
  cruiser(k) {
    k.box(16, 12, 110, '#aab2c0', [0, 0, 0], { nose: [0.25, 0.5], tail: [0.9, 0.9] });
    k.box(5, 44, 54, '#c6ccd6', [0, 4, 14], { nose: [0.7, 0.3], tail: [0.9, 0.7], shift: [0, -3] });
    k.box(5.2, 3, 52, '#c9a24a', [0, 12, 15], { nose: [0.7, 1] });
    k.box(20, 5, 60, NAVY, [0, -2, 6], { nose: [0.4, 0.8] });
    k.box(3.4, 7, 9, '#dfe3ea', [0, 30, 20], { nose: [0.6, 0.5] }); k.box(3, 1, 0.6, '#bfe6ff', [0, 31, 15.4], { glow: 1 });
    k.both((s) => { k.box(9, 9, 34, '#98a2b2', [s * 12, -1, 34], { nose: [0.5, 0.4] }); k.nozzle(4, [s * 12, -1, 53], '#8ce0ff'); k.nozzle(3, [s * 3.6, 2, 57], '#8ce0ff'); });
    for (const at of [[0, 8, -34], [0, -8, -20], [9, 5, -4], [-9, 5, -4], [12, 5, 30], [-12, 5, 30]]) { k.tube(1.6, 2, 2, STEEL, at, { axis: 'y' }); k.turrets.push([at[0], at[1] + Math.sign(at[1]) * 2, at[2]]); }
    k.greeble(70, [0, 6.4, 0, 12, 1, 80], 2.6, ['#98a2b2', '#7d879a', '#c6ccd6'], 51);
  },
  // 恒星代理：死んだ帝星のかわりに、小さな太陽を背負って進む大きな艦
  proxy(k) {
    k.box(70, 46, 620, '#3d4356', [0, 0, -40], { nose: [0.12, 0.2], tail: [1, 1] });
    k.box(96, 14, 420, '#2c3144', [0, -10, 10], { nose: [0.3, 0.8] });
    k.box(18, 150, 260, '#545c73', [0, 40, 110], { nose: [0.5, 0.2], tail: [0.9, 0.9], shift: [0, -40] });
    k.box(18.6, 6, 250, '#d2a748', [0, 64, 112], { nose: [0.5, 1], shift: [0, -46] });
    k.box(71, 3, 560, '#d2a748', [0, 8, -50], { nose: [0.16, 1] });
    k.both((s) => {
      for (let i = 0; i < 5; i += 1) k.box(12, 60 - i * 7, 40, '#4a5167', [s * (40 + i * 2), -14 + i, 190 - i * 76], { nose: [0.5, 0.5], rot: [0, 0, s * 0.25] });
      k.nozzle(18, [s * 26, -6, 285], '#ffd98a');
    });
    k.ring(168, 9, '#d2a748', [0, 60, 300], { tube: 8, sides: 72 }); k.ring(150, 3, '#fff0c0', [0, 60, 300], { tube: 6, sides: 72, glow: 1.3 });
    for (let i = 0; i < 12; i += 1) { const a = (i / 12) * TAU; k.box(5, 34, 9, '#545c73', [Math.cos(a) * 184, 60 + Math.sin(a) * 184, 300], { rot: [0, 0, a - Math.PI / 2], nose: [0.6, 0.6] }); if (i % 3 === 0) k.box(6, 120, 8, '#3d4356', [Math.cos(a) * 104, 60 + Math.sin(a) * 104, 302], { rot: [0, 0, a - Math.PI / 2] }); }
    for (const z of [-260, -180, -100, -20, 60]) for (const s of [1, -1]) { const at = [s * (4 + (z + 260) * 0.06), 9 + (z + 260) * 0.045, z]; k.tube(5, 7, 6, STEEL, at, { axis: 'y' }); k.turrets.push([at[0], at[1] + 7, at[2]]); }
    k.greeble(150, [0, 20, 40, 60, 6, 340], 9, ['#4a5167', '#3d4356', '#636c85'], 61);
  },
  tower(k) {
    k.tube(7, 11, 60, '#8b95a6', [0, 0, 0], { axis: 'y', sides: 8 }); k.ring(20, 2, NAVY, [0, 16, 0], { rot: [Math.PI / 2, 0, 0] }); k.ring(26, 1.6, '#c9a24a', [0, -4, 0], { rot: [Math.PI / 2, 0, 0] });
    k.ball(6.5, '#8ce0ff', [0, 35, 0], { glow: 1.2, detail: 2 });
    for (let i = 0; i < 4; i += 1) { const a = i * TAU / 4; k.box(1.4, 1.4, 22, STEEL, [Math.sin(a) * 15, 8, Math.cos(a) * 15], { rot: [0, a, 0] }); }
    k.turrets.push([0, 31, 9], [0, -24, 12], [0, -24, -12]); k.greeble(24, [0, -20, 0, 16, 14, 16], 3, [STEEL, '#56606f'], 71);
  },
  // ── そのほか
  league(k) {
    k.box(2.6, 1.6, 7, '#47705f', [0, 0, 0], { nose: [0.3, 0.4], tail: [0.8, 0.8] });
    k.box(1.1, 0.6, 1.6, GLASS, [0, 0.8, -0.9], { glow: 0.45, rot: [0.25, 0, 0] });
    k.both((s) => { k.box(3.6, 0.3, 2.3, BONE, [s * 2.6, 0, 1.9], { rot: [0, s * -0.5, s * 0.12] }); k.tube(0.5, 0.6, 3.6, '#2f4a40', [s * 4.2, 0.2, 2.2]); k.nozzle(0.5, [s * 4.2, 0.2, 4.3], '#c8ffb0'); k.gun([s * 1.3, -0.4, -2.8], 2.8); });
    k.nozzle(0.6, [0, 0, 3.8], '#c8ffb0');
  },
  hauler(k) {
    k.box(3, 3, 24, SOOT, [0, 0, 0]); k.box(7, 6, 6, '#8f9a94', [0, 1, -13], { nose: [0.6, 0.6] }); k.box(5, 1, 0.5, GLASS, [0, 2.4, -15.6], { glow: 0.5, rot: [0.4, 0, 0] });
    const r = seeded(77); const boxes = ['#7c5a3c', '#5d6f63', '#8c8478', '#40506a', '#9a4a34'];
    for (let i = 0; i < 4; i += 1) for (const s of [1, -1]) k.box(4.6, 5.2, 4.6, boxes[Math.floor(r() * boxes.length)], [s * 3.9, 0, -6.6 + i * 5]);
    k.box(9, 6, 5, STEEL, [0, 0, 14], { tail: [0.8, 0.8] }); k.both((s) => k.nozzle(1.7, [s * 2.6, 0, 17]));
  },
  // 箱舟：氷の盾をかぶり、四十年を走ってきた移民船
  ark(k) {
    k.ball(78, '#c8dbe6', [0, 0, -420], { detail: 2, squash: [1, 1, 0.35] }); k.ring(84, 7, '#70757c', [0, 0, -402], { sides: 40 });
    k.tube(30, 34, 760, '#5c5f63', [0, 0, 0], { sides: 14 });
    for (let i = 0; i < 6; i += 1) { k.tube(58, 58, 74, i % 2 ? '#8e8a80' : '#a39c8d', [0, 0, -310 + i * 104], { sides: 20 }); k.ring(59, 3, '#c9a24a', [0, 0, -310 + i * 104], { sides: 40 }); }
    for (let i = 0; i < 6; i += 1) { const a = (i / 6) * TAU; k.box(7, 7, 600, '#45484d', [Math.cos(a) * 66, Math.sin(a) * 66, 0], { rot: [0, 0, a] }); }
    k.tube(50, 76, 90, '#45484d', [0, 0, 380], { sides: 16 });
    for (let i = 0; i < 5; i += 1) { const a = (i / 5) * TAU; k.nozzle(20, [Math.cos(a) * 42, Math.sin(a) * 42, 440], '#cfe4ff'); }
    k.greeble(90, [0, 0, 0, 120, 120, 560], 12, ['#8e8a80', '#70757c', '#5c5f63'], 81);
  },
  crate(k) { k.box(2, 2, 2.6, OCHRE, [0, 0, 0]); for (const z of [-0.9, 0.9]) k.box(2.16, 2.16, 0.24, SOOT, [0, 0, z]); k.box(0.7, 0.3, 0.7, '#ffe09a', [0, 1.05, 0], { glow: 1.4 }); },
  buoy(k) { k.ring(26, 1, STEEL, [0, 0, 0], { sides: 40 }); for (let i = 0; i < 8; i += 1) { const a = (i / 8) * TAU; k.ball(1.5, '#ffcf70', [Math.cos(a) * 26, Math.sin(a) * 26, 0], { glow: 1.5 }); } },
  missile(k) { k.tube(0.1, 0.24, 2.2, WHITE, [0, 0, 0], { sides: 6 }); k.box(1, 0.06, 0.5, RUST, [0, 0, 0.9]); k.box(0.06, 1, 0.5, RUST, [0, 0, 0.9]); k.engines.push({ at: [0, 0, 1.2], r: 0.26, color: '#ffe0a8' }); },
};

const cache = new Map();
function partsOf(name) {
  if (!cache.has(name)) {
    const k = new Kit();
    (SHIPS[name] || PLACES[name])(k);
    cache.set(name, k.finish(['cruiser', 'tower', 'hauler'].includes(name) ? MATERIAL.large : ['proxy', 'ark'].includes(name) || PLACES[name] ? MATERIAL.giant : MATERIAL.small));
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

const PLACES = {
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

// ─────────────────────────────── 人工惑星「揺籃」。区画の段に合わせて、外板や灯りが増えていく

export const CRADLE_R = 420;
export class Cradle {
  constructor() {
    this.group = new THREE.Group();
    const R = CRADLE_R;
    // 骨組み
    const wire = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(R * 0.965, 5), 1);
    this.group.add(new THREE.LineSegments(wire, new THREE.LineBasicMaterial({ color: '#6c7480' })));
    // 中身：暗い核と、動力炉の光
    const inner = new Kit();
    inner.ball(R * 0.5, '#2c3038', [0, 0, 0], { detail: 3 });
    for (const rot of [[0, 0, 0], [Math.PI / 2, 0, 0], [0, Math.PI / 2, 0]]) inner.ring(R * 0.72, 9, '#454b55', [0, 0, 0], { rot, sides: 60 });
    const r = seeded(7);
    for (let i = 0; i < 40; i += 1) { const d = V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); const q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d)); inner.box(9, 9, R * 0.48, '#383d46', d.clone().multiplyScalar(R * 0.72).toArray(), { rot: [q.x, q.y, q.z] }); }
    this.inner = new THREE.Mesh(merge(inner.solid), MATERIAL.giant);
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
    this.extra.add(new THREE.Mesh(merge(k.solid), MATERIAL.giant), new THREE.Mesh(merge(k.glow), GLOW));
  }
  update(time) { this.core.material.uniforms.time.value = time * 0.4; }
}

// ─────────────────────────────── 岩

export function rockGeometry(seed) {
  const r = seeded(seed);
  const g = new THREE.IcosahedronGeometry(1, 3);
  const p = g.attributes.position;
  const a = [r() * 9, r() * 9, r() * 9], stretch = [0.8 + r() * 0.5, 0.65 + r() * 0.4, 0.8 + r() * 0.5];
  const v = V();
  for (let i = 0; i < p.count; i += 1) {
    v.fromBufferAttribute(p, i);
    const bump = Math.sin(v.x * 3.1 + a[0]) * Math.sin(v.y * 3.7 + a[1]) * Math.sin(v.z * 3.3 + a[2]) * 0.3 + Math.sin(v.x * 8 + a[1]) * Math.sin(v.y * 7 + a[2]) * Math.sin(v.z * 9 + a[0]) * 0.09;
    v.multiplyScalar(1 + bump);
    p.setXYZ(i, v.x * stretch[0], v.y * stretch[1], v.z * stretch[2]);
  }
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
  g.deleteAttribute('uv');
  return g;
}
export const ROCK_MATERIAL = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0.05, flatShading: true });
