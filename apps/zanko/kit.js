// AFTERGLOW：3Dの形を組み立てる道具と、外板の材質。画像は使わず、形も模様も計算で作る。
// 向きは、船首が -Z、上が +Y。
import * as THREE from './three.module.min.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const TAU = Math.PI * 2;
// いつも同じ並びになる乱数（形が、見るたびに変わらないように）
export function seeded(seed) {
  let a = seed * 1013 + 7;
  return () => { a = (a * 16807) % 2147483647; return (a & 0xfffffff) / 0xfffffff; };
}

// ─────────────────────────────── 材質

// 外板。継ぎ目・へこみ・はげた塗装・汚れ・窓の灯りを、形の座標から計算して描く。
// style は造船所の模様の番号（0 は無地）。STYLES の順。
// 部品ごとの「ざらつき・金属らしさ・古び」は、頂点の surf に入っている
export const STYLES = ['', 'holloway', 'eisenbruch', 'hayate', 'jinglan', 'nordhav', 'arsenale'];
export function hullMaterial(panel, windows = 0, options = {}, style = 0) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4, ...options });
  material.userData.lit = { value: windows };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lit = material.userData.lit; shader.uniforms.style = { value: style };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 surf; varying vec3 vSurf; varying vec3 vAt; varying vec3 vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vFace = normal; vSurf = surf;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform float lit; uniform int style; uniform mat3 normalMatrix; varying vec3 vSurf; varying vec3 vAt; varying vec3 vFace;
      float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n21(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      // 青海波：重なりあう輪。手前（下）の輪が、奥の輪をかくす
      float waves(vec2 p) { float base = floor(p.y * 4.0); for (int j = 2; j >= 0; j--) { float row = base - float(j); float side = mod(row, 2.0) * 0.5; vec2 c = vec2(floor(p.x - side + 0.5) + side, row * 0.25); float d = length(p - c); if (d < 0.5) return smoothstep(0.3, 0.36, abs(fract(d * 6.0) - 0.5)); } return 0.0; }
      // 染付の雲：ゆがめた地形の等高線
      float clouds(vec2 p) { float v = n21(p * 1.3 + 2.2 * vec2(n21(p * 1.1), n21(p * 1.1 + 9.0))); float d = abs(fract(v * 4.0) - 0.5); return 1.0 - smoothstep(0.05, 0.1, d) + 0.3 * step(0.5, fract(v * 2.0)) * smoothstep(0.15, 0.2, d); }
      // 編み物の雪の花：点の目で描く
      float knit(vec2 p) { vec2 m = abs(mod(floor(p), 12.0) - 6.0); float far = m.x + m.y; float low = min(m.x, m.y), high = max(m.x, m.y); return step(high - low, 0.5) * step(high, 4.5) * step(0.5, high) + step(abs(high - low * 2.0), 0.5) * step(high, 4.5) * step(1.5, high) + step(5.5, m.y) * mod(m.x, 2.0) + step(5.5, m.x) * step(m.y, 1.5); }
      // 雷文：角ばったうずまき
      float meander(vec2 p) { ivec2 c = ivec2(int(mod(p.x, 6.0)), int(p.y)); int rows[5] = int[5](63, 1, 29, 17, 31); return c.y >= 0 && c.y < 5 && ((rows[c.y] >> c.x) & 1) == 1 ? 1.0 : 0.0; }
      // 五つの角の星
      float star(vec2 p) { float a = mod(atan(p.x, p.y) + 0.6283, 1.2566) - 0.6283; return smoothstep(0.02, -0.02, length(p) * cos(a) + abs(sin(a)) * length(p) * 1.9 - 0.3); }
      float panelLine = 1.0, panelFar = 0.0, panelTone = 0.5, chip = 0.0, grime = 0.5; vec3 lamp = vec3(0.0); vec3 panelTilt = vec3(0.0);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float aged = vSurf.x > 0.0 ? vSurf.z : 0.5;
      vec3 way = abs(normalize(vFace));
      vec2 uvp = (way.x > 0.58 ? vAt.zy : way.y > 0.58 ? vAt.xz : vAt.xy) * ${panel.toFixed(4)};
      vec2 flow = (way.x > 0.58 ? vAt.yz : way.y > 0.58 ? vAt.xz : vAt.xy) * ${panel.toFixed(4)};
      vec2 wide = fwidth(uvp) * 1.6; float fat = max(wide.x, wide.y);
      panelFar = clamp(1.0 - fat * 1.5, 0.0, 1.0);
      // 大きな板を並べ、ところどころを細かく割る
      vec2 cell = uvp * vec2(1.0, 1.6); cell.x += step(1.0, mod(cell.y, 2.0)) * 0.5;
      vec2 id = floor(cell), f = fract(cell); float kind = h21(id + 17.0);
      vec2 cut = kind > 0.82 ? vec2(3.0, 2.0) : kind > 0.5 ? vec2(2.0, 1.0) : vec2(1.0); vec2 g = f * cut; id += floor(g) * 0.37; g = fract(g);
      vec2 rim = min(g, 1.0 - g) / cut / vec2(1.0, 1.6); float near = min(rim.x, rim.y);
      panelLine = mix(1.0, smoothstep(0.004, 0.012 + fat, near), panelFar * min(1.0, 0.014 / max(fat, 1e-4)));
      panelTone = h21(id + 3.1);
      // 板のふちの丸みと、板ごとのわずかな傾き。光の映りかたが板ごとに変わる
      vec3 axisU = way.x > 0.58 ? vec3(0, 0, 1) : vec3(1, 0, 0), axisV = way.y > 0.58 ? vec3(0, 0, 1) : vec3(0, 1, 0);
      float round = (1.0 - smoothstep(0.0, 0.035, near)) * smoothstep(0.03, 0.008, fat);
      panelTilt = (rim.x < rim.y ? axisU * sign(g.x - 0.5) : axisV * sign(g.y - 0.5)) * round * 0.4 + (axisU * (h21(id + 5.7) - 0.5) + axisV * (h21(id + 9.3) - 0.5)) * 0.07 * panelFar;
      float vent = step(0.9, h21(id + 31.0)) * panelFar * step(0.12, g.x) * step(g.x, 0.88); vent *= smoothstep(0.35, 0.6, abs(fract(g.y * 5.0) - 0.5) * 2.0);
      grime = n21(flow * vec2(6.0, 0.8)) * 0.55 + n21(uvp * 2.1 + 7.0) * 0.45;
      chip = smoothstep(0.7, 0.8, n21(uvp * 11.0) * 0.5 + n21(uvp * 29.0) * 0.2 + (1.0 - smoothstep(0.0, 0.1, near)) * 0.3 + grime * 0.12) * aged * max(0.25, panelFar);
      if (style > 0 && vSurf.y < 0.72 && vSurf.x > 0.1) {
        float bright = step(0.3, dot(diffuseColor.rgb, vec3(0.33))), show = clamp(1.35 - fat * 14.0, 0.0, 1.0), ink = 0.0; vec3 dye = vec3(0.0);
        if (style == 1) {
          if (bright > 0.5) { float x = abs(abs(vAt.x * ${panel.toFixed(4)}) - 0.13); ink = way.y > 0.58 ? 1.0 - smoothstep(0.035, 0.035 + fat, x) : 0.0; dye = vec3(0.55, 0.025, 0.04); show = 1.0; }
          else if (diffuseColor.b > diffuseColor.r * 2.5) { vec2 p = uvp * 2.6; p.x += step(1.0, mod(p.y, 2.0)) * 0.5; ink = star(fract(p) - 0.5) * step(0.5, n21(floor(uvp * 0.8) * 3.7)); dye = vec3(0.8); }
        } else if (style == 2) { float warn = step(0.9, h21(id + 51.0)); ink = warn * smoothstep(0.24, 0.26, abs(fract((uvp.x + uvp.y) * 3.0) - 0.5)) * step(0.1, diffuseColor.r); dye = vec3(0.012); }
        else if (style == 3) { ink = waves(uvp * 2.4) * smoothstep(0.5, 0.56, n21(uvp * 0.45 + 4.0)) * bright; dye = vec3(0.6, 0.045, 0.015); }
        else if (style == 4) { ink = clouds(uvp * 1.7) * smoothstep(0.5, 0.53, n21(uvp * 0.6 + 3.0)) * bright; dye = vec3(0.006, 0.05, 0.36); show = clamp(1.6 - fat * 8.0, 0.0, 1.0); }
        else if (style == 5) { float band = fract(vAt.z * ${panel.toFixed(4)} * 0.42 + 0.15); vec2 p = vec2(atan(vAt.x, vAt.y) * 15.2789, band * 52.0); ink = min(1.0, knit(p)) * step(band, 0.23) * (1.0 - bright); dye = vec3(0.62, 0.7, 0.78); show = clamp(1.3 - max(fwidth(vAt.z) * ${panel.toFixed(4)} * 22.0, 0.0), 0.0, 0.85); }
        else { float across = mod(uvp.y, 1.4) * 14.0; ink = meander(vec2(uvp.x * 14.0, across)) + step(abs(across - 6.5), 0.5) + step(abs(across + 1.5), 0.5); dye = vec3(0.5, 0.26, 0.06); }
        diffuseColor.rgb = mix(diffuseColor.rgb, dye, clamp(ink, 0.0, 1.0) * show);
      }
      diffuseColor.rgb *= mix(1.0, 0.88 + panelTone * 0.2, panelFar) * mix(1.0, 0.6 + grime * 0.62, 0.25 + aged * 0.6) * (1.0 - vent * 0.7);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.29, 0.28), chip * 0.7) * mix(0.42, 1.0, panelLine);
      if (lit > 0.0) {
        vec2 w = uvp * vec2(9.0, 7.0); vec2 wi = floor(w), wf = fract(w); vec2 ww = fwidth(w);
        float show = clamp(1.3 - max(ww.x, ww.y), 0.0, 1.0);
        float open = step(1.0 - lit * (0.35 + n21(wi * 0.13) * 1.1), h21(wi + 3.0)) * step(way.y, 0.8);
        float box = smoothstep(0.18, 0.3, wf.x) * smoothstep(0.18, 0.3, 1.0 - wf.x) * smoothstep(0.3, 0.4, wf.y) * smoothstep(0.3, 0.4, 1.0 - wf.y);
        lamp = mix(vec3(1.0, 0.66, 0.32), vec3(0.7, 0.88, 1.0), step(0.8, h21(wi + 9.0))) * open * mix(0.1, box, show) * (1.2 + h21(wi + 5.0) * 2.4);
      }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vSurf.x > 0.0 ? vSurf.x : roughness;
      roughnessFactor = clamp(roughnessFactor + (panelTone - 0.5) * 0.16 * panelFar + (0.5 - grime) * 0.5 * aged - chip * 0.15, 0.05, 1.0);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(vSurf.x > 0.0 ? vSurf.y : metalness, 0.85, chip);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + normalMatrix * panelTilt * faceDirection);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lamp;');
  };
  material.customProgramCacheKey = () => `hull${panel}`;
  return material;
}
export const MATERIAL = {
  small: hullMaterial(0.3),
  medium: hullMaterial(0.17, 0.05),
  large: hullMaterial(0.045, 0.1),
  giant: hullMaterial(0.02, 0.12),
};
// 造船所ごとの外板。模様の番号がちがうだけなので、重くならない
const SIZES = { small: [0.3], medium: [0.17, 0.05], large: [0.045, 0.1] }, skins = new Map();
export function skinOf(size, maker) {
  const key = `${size}/${maker}`; if (!maker) return MATERIAL[size];
  if (!skins.has(key)) skins.set(key, hullMaterial(SIZES[size][0], SIZES[size][1] || 0, {}, STYLES.indexOf(maker)));
  return skins.get(key);
}
export const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true });

// 表面の種類：[ざらつき, 金属らしさ, 古び]
export const SURF = { paint: [0.46, 0.25, 0.55], bare: [0.34, 0.85, 0.5], dark: [0.55, 0.55, 0.35], glass: [0.06, 0.92, 0], gloss: [0.2, 0.3, 0.06], gold: [0.22, 0.95, 0.12], organic: [0.3, 0.45, 0.2], iron: [0.42, 0.7, 0.7] };

// ─────────────────────────────── 形を作る計算

// 輪切りの輪（同じ点の数）を順につないで、ふたをした立体にする
function loft(rings, smooth) {
  const n = rings[0].length, points = rings.flat(), index = [];
  for (let r = 0; r < rings.length - 1; r += 1) for (let i = 0; i < n; i += 1) { const a = r * n + i, b = r * n + ((i + 1) % n), c = a + n, d = b + n; index.push(a, b, c, b, d, c); }
  const side = new THREE.BufferGeometry(); side.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3)); side.setIndex(index);
  let skin; if (smooth) { side.computeVertexNormals(); skin = side.toNonIndexed(); } else { skin = side.toNonIndexed(); skin.computeVertexNormals(); }
  const cap = [];
  for (const [ring, flip] of [[rings[0], true], [rings.at(-1), false]]) {
    const mid = [0, 1, 2].map((k) => ring.reduce((s, p) => s + p[k], 0) / n);
    for (let i = 0; i < n; i += 1) { const a = ring[i], b = ring[(i + 1) % n]; cap.push(...mid, ...(flip ? b : a), ...(flip ? a : b)); }
  }
  const lid = new THREE.BufferGeometry(); lid.setAttribute('position', new THREE.Float32BufferAttribute(cap, 3)); lid.computeVertexNormals();
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) out.setAttribute(name, new THREE.Float32BufferAttribute([...skin.attributes[name].array, ...lid.attributes[name].array], 3));
  return outward(out);
}
// 裏返しになった立体を、表に直す
function outward(g) {
  const p = g.attributes.position.array, m = g.attributes.normal.array; let volume = 0;
  for (let i = 0; i < p.length; i += 9) volume += p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) - p[i + 1] * (p[i + 3] * p[i + 8] - p[i + 5] * p[i + 6]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]);
  if (volume < 0) { for (let i = 0; i < p.length; i += 9) for (const a of [p, m]) for (let j = 0; j < 3; j += 1) { const t = a[i + 3 + j]; a[i + 3 + j] = a[i + 6 + j]; a[i + 6 + j] = t; } for (let i = 0; i < m.length; i += 1) m[i] = -m[i]; }
  return g;
}

// ─────────────────────────────── 部品を組み立てる

export class Kit {
  constructor() { this.solid = []; this.glow = []; this.engines = []; this.guns = []; this.turrets = []; this.surf = SURF.paint; }

  put(geometry, color, { at = [0, 0, 0], rot = [0, 0, 0], glow = 0, surf = this.surf } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.applyMatrix4(new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(1, 1, 1)));
    const tint = new THREE.Color(color).multiplyScalar(glow || 1);
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3), surface = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) { tint.toArray(colors, i * 3); surface.set(surf, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3)); g.setAttribute('surf', new THREE.BufferAttribute(surface, 3));
    (glow ? this.glow : this.solid).push(g);
    return this;
  }

  // 角を面取りした箱。nose と tail で前後の面を縮め、shift で前の面をずらすと、くさび形になる
  box(w, h, d, color, at, { nose = [1, 1], tail = [1, 1], shift = [0, 0], back = [0, 0], bevel = 0.13, ...rest } = {}) {
    const b = Math.min(w, h, d) * bevel, ring = (z, inset, front) => {
      const x = w / 2 - inset, y = h / 2 - inset, [sx, sy] = front ? nose : tail, [mx, my] = front ? shift : back;
      return [[x, y - b], [x - b, y], [b - x, y], [-x, y - b], [-x, b - y], [b - x, -y], [x - b, -y], [x, b - y]].map(([px, py]) => [px * sx + mx, py * sy + my, z]);
    };
    return this.put(loft([ring(-d / 2, b, true), ring(-d / 2 + b, 0, true), ring(d / 2 - b, 0, false), ring(d / 2, b, false)], false), color, { at, ...rest });
  }
  // 面取りしない、ただの箱（こまかい部品むけ）
  block(w, h, d, color, at, rest = {}) { return this.put(new THREE.BoxGeometry(w, h, d), color, { at, ...rest }); }

  // 胴。cuts は前から順に [z, 幅, 高さ, x, y]。power が大きいほど角ばり、flat で平らな面の集まりになる
  body(cuts, color, { n = 22, power = 2.4, flat = false, ...rest } = {}) {
    const rings = cuts.map(([z, w, h, x = 0, y = 0]) => Array.from({ length: n }, (_, i) => { const a = ((i + (flat ? 0.5 : 0)) / n) * TAU, c = Math.cos(a), s = Math.sin(a), e = 2 / power; return [x + Math.sign(c) * Math.abs(c) ** e * w / 2, y + Math.sign(s) * Math.abs(s) ** e * h / 2, z]; }));
    return this.put(loft(rings, !flat), color, rest);
  }
  // 翼。根もとと先の位置、前後の長さ（rc・tc）、厚み
  wing(root, tip, rc, tc, color, { thick = 0.34, end = 0.14, ...rest } = {}) {
    const span = V(...tip).sub(V(...root)), up = span.clone().cross(V(0, 0, 1)).normalize();
    const ring = (at, c, t) => [[0, 0], [0.28, 0.5], [0.7, 0.42], [1, 0.06], [1, -0.06], [0.7, -0.42], [0.28, -0.5]].map(([z, y]) => [at[0] + up.x * y * t, at[1] + up.y * y * t, at[2] + (z - 0.5) * c]);
    return this.put(loft([ring(root, rc, thick), ring(tip, tc, end)], false), color, rest);
  }
  // 筒。front・back は前後の半径で、z方向に伸びる
  tube(front, back, length, color, at, { sides = 14, open = false, axis = 'z', facet = false, ...rest } = {}) {
    const g = new THREE.CylinderGeometry(front, back, length, sides, 1, open).toNonIndexed();
    if (facet) g.computeVertexNormals();               // 岩や結晶のように、角を立てる
    if (axis === 'z') g.rotateX(-Math.PI / 2);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    return this.put(g, color, { at, ...rest });
  }
  ball(r, color, at, { detail = 2, squash = [1, 1, 1], facet = false, ...rest } = {}) { const g = new THREE.IcosahedronGeometry(r, detail).scale(...squash); if (facet) g.computeVertexNormals(); return this.put(g, color, { at, ...rest }); }
  ring(r, thick, color, at, { sides = 24, arc = TAU, tube = 8, ...rest } = {}) { return this.put(new THREE.TorusGeometry(r, thick, tube, sides, arc), color, { at, ...rest }); }
  // 回転体。line は [半径, z] を前から順に
  lathe(line, color, at, { sides = 20, ...rest } = {}) { return this.put(new THREE.LatheGeometry(line.map(([r, z]) => new THREE.Vector2(r, z)), sides).rotateX(Math.PI / 2), color, { at, ...rest }); }

  // 操縦席のガラス
  canopy(w, h, d, at, color = '#3c6f8c') { const [x, y, z] = at; this.body([[z - d / 2, w * 0.3, h * 0.2, x, y - h * 0.12], [z - d * 0.3, w * 0.8, h * 0.66, x, y], [z, w, h, x, y], [z + d * 0.3, w * 0.85, h * 0.8, x, y], [z + d / 2, w * 0.4, h * 0.3, x, y - h * 0.1]], color, { surf: SURF.glass, n: 16, power: 2.1 }); return this; }
  lamp(r, color, at, glow = 3) { return this.ball(r, color, at, { detail: 1, glow }); }
  strip(w, h, d, color, at, glow = 2.2, rest = {}) { return this.block(w, h, d, color, at, { glow, ...rest }); }

  // 噴射口。あとで炎と尾をつける場所を覚えておく
  nozzle(r, at, color = '#ffb070') {
    this.lathe([[r * 0.82, -r * 0.8], [r * 1.1, -r * 0.45], [r * 1.14, r * 0.1], [r * 0.98, r * 0.62], [r * 0.9, r * 0.76], [r * 0.8, r * 0.7], [r * 0.62, r * 0.1]], '#3b3a3d', at, { surf: SURF.bare, sides: 18 });
    this.ring(r * 1.1, r * 0.06, '#6f6a66', [at[0], at[1], at[2] - r * 0.1], { sides: 18, tube: 5, surf: SURF.bare });
    this.tube(r * 0.7, r * 0.7, 0.05, color, [at[0], at[1], at[2] + r * 0.12], { glow: 2.4, sides: 18 });
    this.tube(r * 0.36, r * 0.36, 0.06, '#fff4e0', [at[0], at[1], at[2] + r * 0.15], { glow: 4, sides: 12 });
    this.engines.push({ at: [at[0], at[1], at[2] + r * 0.45], r, color });
    return this;
  }
  // 砲。根もとの箱・筒・先の輪
  gun(at, length = 2.4, color = '#4a4b52', r = 0.17) {
    this.tube(r * 0.75, r, length, color, at, { sides: 8, surf: SURF.bare }); this.tube(r * 1.5, r * 1.5, length * 0.14, '#26272c', [at[0], at[1], at[2] - length * 0.42], { sides: 8, surf: SURF.bare });
    this.box(r * 3.4, r * 3.4, length * 0.34, color, [at[0], at[1], at[2] + length * 0.38], { surf: SURF.dark });
    this.guns.push([at[0], at[1], at[2] - length / 2]);
    return this;
  }
  turret(at, r = 1, color = '#7d838a') { const up = at[1] < 0 ? -1 : 1; this.tube(r * 1.25, r * 1.35, r * 0.5, '#3a3c42', at, { axis: 'y', surf: SURF.dark }); this.ball(r, color, [at[0], at[1] + up * r * 0.3, at[2]], { squash: [1, 0.7, 1.1] }); for (const s of [-1, 1]) this.tube(r * 0.13, r * 0.16, r * 2.4, '#2b2c31', [at[0] + s * r * 0.4, at[1] + up * r * 0.5, at[2] - r * 1.4], { sides: 6, surf: SURF.bare }); this.turrets.push([at[0], at[1] + up * r, at[2]]); return this; }
  both(fn) { fn(1); fn(-1); return this; }
  // こまごました突起を散らして、使いこんだ感じを出す
  greeble(n, area, size, colors, seed) {
    const r = seeded(seed), [cx, cy, cz, w, h, d] = area;
    for (let i = 0; i < n; i += 1) { const s = size * (0.4 + r() * 0.9); this.block(s * (0.5 + r()), s * 0.5, s * (0.6 + r() * 1.4), colors[Math.floor(r() * colors.length)], [cx + (r() - 0.5) * w, cy + (r() - 0.5) * h, cz + (r() - 0.5) * d], { surf: SURF.iron }); }
    return this;
  }
  finish(material) { return { solid: merge(this.solid), glow: this.glow.length ? merge(this.glow) : null, material, engines: this.engines, guns: this.guns, turrets: this.turrets }; }
}

export function merge(list) {
  const total = list.reduce((sum, g) => sum + g.attributes.position.count, 0);
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color', 'surf']) {
    const data = new Float32Array(total * 3);
    let at = 0;
    for (const g of list) { data.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(data, 3));
  }
  list.forEach((g) => g.dispose());
  out.computeBoundingSphere();
  return out;
}
