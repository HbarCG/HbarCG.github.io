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
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 surf; attribute float nook; varying float vNook; varying vec3 vSurf; varying vec3 vAt; varying vec3 vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vFace = normal; vSurf = surf; vNook = nook;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform float lit; uniform int style; uniform mat3 normalMatrix; varying float vNook; varying vec3 vSurf; varying vec3 vAt; varying vec3 vFace;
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
      // 近くで見たときだけ：細い継ぎ目と、板のふちの鋲、薄いすり傷、登録番号らしい印
      float close = clamp(1.25 - fat * 34.0, 0.0, 1.0); float fine = 1.0;
      if (close > 0.0) {
        vec2 small = g * cut.yx * vec2(3.0, 2.0), sg = fract(small); float pick = h21(id + floor(small) * 0.31 + 2.0); vec2 edge = min(sg, 1.0 - sg) / vec2(3.0, 2.0); float seam = smoothstep(0.0, 0.004 + fat * 0.8, min(edge.x, edge.y));
        float bolt = smoothstep(0.011, 0.006, length(vec2(near - 0.03, (fract((rim.x < rim.y ? f.y / 1.6 : f.x) * 22.0) - 0.5) / 22.0)));
        float scratch = smoothstep(0.93, 1.0, n21(uvp * vec2(90.0, 5.0) + h21(id) * 40.0)) * aged;
        vec2 mark = (f - vec2(0.07, 0.8)) * vec2(60.0, 60.0 * 1.0); vec2 mc = floor(mark / vec2(4.0, 1.0)); vec2 mf = floor(mark) - mc * vec2(4.0, 0.0); float code = step(0.62, kind) * step(0.0, mark.x) * step(mark.x, 15.0) * step(0.0, mark.y) * step(mark.y, 5.0) * step(mf.x, 2.5) * step(0.42, h21(vec2(mf.x + mc.x * 5.0, mf.y) + id));
        fine = mix(1.0, mix(0.72, 1.0, seam) * (0.94 + pick * 0.1), close); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.r > 0.25 ? vec3(0.05) : vec3(0.55), code * close * 0.75); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42), (scratch * 0.3 + bolt * 0.35) * close);
        panelTilt += (axisU * (pick - 0.5) + axisV * (h21(id + floor(small) + 8.0) - 0.5)) * 0.05 * close;
      }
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
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.29, 0.28), chip * 0.7) * mix(0.42, 1.0, panelLine) * fine;
      if (lit > 0.0) {
        // 窓は、階ごとに並べる。灯る階と、灯る区画を決めてから、ひとつずつの窓を開ける
        vec2 w = uvp * vec2(17.0, 9.0); vec2 wi = floor(w), wf = fract(w); vec2 ww = fwidth(w); float wide2 = max(ww.x, ww.y);
        float show = clamp(1.5 - wide2 * 1.5, 0.0, 1.0);
        float deck = h21(vec2(floor(wi.x / 23.0) * 3.1, wi.y + 11.0)), part = n21(vec2(wi.x * 0.11, wi.y * 0.37) + 5.0), lively = step(1.0 - lit * (0.7 + part * 2.2), deck) * step(0.3, part), stray = step(1.0 - lit * 0.14, h21(wi + 3.0));
        float open = max(lively * step(0.26, h21(wi + 3.3)), stray) * step(way.y, 0.8);
        float box = smoothstep(0.1, 0.26, wf.x) * smoothstep(0.1, 0.26, 1.0 - wf.x) * smoothstep(0.24, 0.36, wf.y) * smoothstep(0.24, 0.36, 1.0 - wf.y);
        // 1つの窓が点より小さくなったら、灯る階をうっすら光らせるだけにする（ちらつかない）
        float mean = lively * 0.3 * step(way.y, 0.8) * clamp(2.2 - ww.y * 1.1, 0.0, 1.0);
        vec3 tone = mix(vec3(1.0, 0.66, 0.32), vec3(0.7, 0.88, 1.0), step(0.82, h21(vec2(floor(wi.x / 9.0), wi.y) + 9.0)));
        lamp = tone * mix(mean * 0.8, open * box * (0.9 + h21(wi + 5.0) * 1.9), show);
      }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vSurf.x > 0.0 ? vSurf.x : roughness;
      roughnessFactor = clamp(roughnessFactor + (panelTone - 0.5) * 0.16 * panelFar + (0.5 - grime) * 0.5 * aged - chip * 0.15, 0.05, 1.0);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(vSurf.x > 0.0 ? vSurf.y : metalness, 0.85, chip);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + normalMatrix * panelTilt * faceDirection);')
      // 奥まった所は暗く。まわりから回りこむ光を主に弱め、太陽の光は少しだけ弱める
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      { float open = 1.0 - vNook; reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open * open; reflectedLight.directDiffuse *= mix(1.0, open, 0.45); reflectedLight.directSpecular *= mix(1.0, open, 0.7); }`)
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
  finish(material) { return { solid: shaded(merge(this.solid)), glow: this.glow.length ? merge(this.glow) : null, material, engines: this.engines, guns: this.guns, turrets: this.turrets }; }
}

// 奥まり具合（nook：0 は開けた所、1 に近いほど、まわりを部品に囲まれた所）を、頂点ごとに調べて付ける。
// 形を粗います目に写し、頂点から外向きの11方向へ少しずつ進んで、何かに当たった割合をかぞえる。一度だけの計算
const AROUND = Array.from({ length: 11 }, (_, i) => { const z = 0.34 + 0.64 * ((i + 0.5) / 11), d = Math.sqrt(1 - z * z), a = i * 2.39996; return [Math.cos(a) * d, Math.sin(a) * d, z]; });
export function shaded(g) {
  g = split(g); g.computeBoundingBox(); const { min, max } = g.boundingBox, size = Math.max(max.x - min.x, max.y - min.y, max.z - min.z), cell = size / 46, nx = Math.ceil((max.x - min.x) / cell) + 3, ny = Math.ceil((max.y - min.y) / cell) + 3, nz = Math.ceil((max.z - min.z) / cell) + 3, full = new Uint8Array(nx * ny * nz);
  const p = g.attributes.position.array, n = g.attributes.normal.array, count = p.length / 3, nook = new Float32Array(count), slot = (x, y, z) => { const i = Math.floor((x - min.x) / cell) + 1, j = Math.floor((y - min.y) / cell) + 1, k = Math.floor((z - min.z) / cell) + 1; return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : (k * ny + j) * nx + i; };
  for (let i = 0; i < p.length; i += 9) {
    const ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2], vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2], s = Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)) / cell * 1.3));
    for (let a = 0; a <= s; a += 1) for (let b = 0; a + b <= s; b += 1) full[slot(p[i] + (ux * a + vx * b) / s, p[i + 1] + (uy * a + vy * b) / s, p[i + 2] + (uz * a + vz * b) / s)] = 1;
  }
  const seen = new Map();
  for (let i = 0; i < count; i += 1) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], a = n[i * 3], b = n[i * 3 + 1], c = n[i * 3 + 2], key = ((((Math.round((x - min.x) / cell * 4) * 512 + Math.round((y - min.y) / cell * 4)) * 512 + Math.round((z - min.z) / cell * 4)) * 16 + Math.round(a * 4) + 4) * 16 + Math.round(b * 4) + 4) * 16 + Math.round(c * 4) + 4, old = seen.get(key);
    if (old !== undefined) { nook[i] = old; continue; }
    const k = c < -0.999 ? 0 : 1 / (1 + c), flat = c < -0.999, tx = flat ? 0 : 1 - a * a * k, ty = flat ? -1 : -a * b * k, tz = flat ? 0 : -a, sx = flat ? -1 : -a * b * k, sy = flat ? 0 : 1 - b * b * k, sz = flat ? 0 : -b; let sum = 0;
    for (const [e, f, h] of AROUND) { const dx = tx * e + sx * f + a * h, dy = ty * e + sy * f + b * h, dz = tz * e + sz * f + c * h; for (let t = 0; t < 5; t += 1) { const far = cell * (0.9 + t), at = slot(x + a * cell * 1.1 + dx * far, y + b * cell * 1.1 + dy * far, z + c * cell * 1.1 + dz * far); if (at >= 0 && full[at]) { sum += 1 - t * 0.16; break; } } }
    nook[i] = Math.min(0.9, sum / AROUND.length * 1.15); seen.set(key, nook[i]);
  }
  g.setAttribute('nook', new THREE.BufferAttribute(nook, 1)); return g;
}
// 長い三角を、辺のまん中で割る（影のつきかたが細かくなるように）。同じ辺は必ず同じ所で割れるので、すきまはできない。
// 角は12個の数（位置・向き・色・肌）のまとまりとして pool にためて、番号で扱う
function split(g, parts = 11) {
  g.computeBoundingSphere(); const long = (g.boundingSphere.radius * 2 / parts) ** 2, names = ['position', 'normal', 'color', 'surf'], from = names.map((k) => g.attributes[k].array), count = from[0].length / 3, out = [], most = 60000; let pool = new Float32Array(count * 24), used = count;
  for (let i = 0; i < count; i += 1) for (let j = 0; j < 4; j += 1) for (let k = 0; k < 3; k += 1) pool[i * 12 + j * 3 + k] = from[j][i * 3 + k];
  const far = (a, b) => (pool[a * 12] - pool[b * 12]) ** 2 + (pool[a * 12 + 1] - pool[b * 12 + 1]) ** 2 + (pool[a * 12 + 2] - pool[b * 12 + 2]) ** 2;
  const half = (a, b) => { if ((used + 1) * 12 > pool.length) { const wide = new Float32Array(pool.length * 2); wide.set(pool); pool = wide; } for (let k = 0; k < 12; k += 1) pool[used * 12 + k] = (pool[a * 12 + k] + pool[b * 12 + k]) / 2; used += 1; return used - 1; };
  const cut = (a, b, c, deep) => {
    const ab = far(a, b), bc = far(b, c), ca = far(c, a), top = Math.max(ab, bc, ca); if (top <= long || deep > 7 || out.length > most * 3) { out.push(a, b, c); return; }
    if (top === ab) { const m = half(a, b); cut(a, m, c, deep + 1); cut(m, b, c, deep + 1); } else if (top === bc) { const m = half(b, c); cut(a, b, m, deep + 1); cut(a, m, c, deep + 1); } else { const m = half(c, a); cut(a, b, m, deep + 1); cut(m, b, c, deep + 1); }
  };
  for (let i = 0; i < count; i += 3) cut(i, i + 1, i + 2, 0);
  const done = new THREE.BufferGeometry(); names.forEach((name, j) => { const data = new Float32Array(out.length * 3); for (let i = 0; i < out.length; i += 1) { const at = out[i] * 12 + j * 3, x = pool[at], y = pool[at + 1], z = pool[at + 2], l = j === 1 ? Math.hypot(x, y, z) || 1 : 1; data[i * 3] = x / l; data[i * 3 + 1] = y / l; data[i * 3 + 2] = z / l; } done.setAttribute(name, new THREE.BufferAttribute(data, 3)); });
  g.dispose(); done.computeBoundingSphere(); return done;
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
